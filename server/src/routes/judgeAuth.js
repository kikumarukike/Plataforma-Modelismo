import bcrypt from 'bcryptjs';
import express from 'express';
import { Event } from '../models/Event.js';
import { Modelist } from '../models/Modelist.js';
import { clearRefreshCookie, issueRefreshToken, rotateRefreshToken, setRefreshCookie, signAccessToken } from '../utils/authTokens.js';

export const judgeAuthRouter = express.Router();

judgeAuthRouter.post('/login', async (req, res, next) => {
  try {
    const event = await Event.findById(req.body.eventId).lean();
    const modelist = await Modelist.findOne({ email: req.body.email }).lean();

    if (!event || event.isActive === false) {
      return res.status(401).json({ message: 'Credenciales de juez inválidas.' });
    }

    if (event.registrationOpen !== false) {
      return res.status(403).json({ message: 'El registro de modelos aún está abierto. El acceso de jueces se habilitará cuando se cierre la mesa de registro.' });
    }

    if (!modelist) {
      return res.status(401).json({ message: 'Credenciales de juez inválidas.' });
    }

    const judgeRecord = event.judges.find((judge) => String(judge.modelist) === String(modelist._id));

    if (!judgeRecord || !(await bcrypt.compare(req.body.pin, judgeRecord.pinHash))) {
      return res.status(401).json({ message: 'Credenciales de juez inválidas.' });
    }

    const accessToken = signAccessToken({ role: 'judge', event: event._id, modelist: modelist._id, name: modelist.name, email: modelist.email });
    const { token: refreshToken, expiresAt } = await issueRefreshToken('judge', modelist._id, { eventId: event._id });
    setRefreshCookie(res, refreshToken, expiresAt);

    res.json({ accessToken, refreshToken, refreshExpiresAt: expiresAt, judge: { id: modelist._id, name: modelist.name, email: modelist.email }, event: { id: event._id, name: event.name } });
  } catch (error) {
    next(error);
  }
});

judgeAuthRouter.post('/refresh', async (req, res, next) => {
  try {
    const oldToken = req.cookies?.refreshToken || req.headers['x-refresh-token'] || req.body?.refreshToken;
    const rotation = await rotateRefreshToken(oldToken, res, 'judge');

    if (!rotation) {
      return res.status(401).json({ message: 'Sesión expirada. Por favor inicia sesión nuevamente.' });
    }

    const eventId = rotation.record.context?.eventId;
    const judge = await Modelist.findById(rotation.record.subject).select('name email').lean();
    const accessToken = signAccessToken({ role: 'judge', modelist: rotation.record.subject, event: eventId, name: judge?.name, email: judge?.email });
    res.json({ accessToken, refreshToken: rotation.token, refreshExpiresAt: rotation.expiresAt, judge: { id: rotation.record.subject }, event: { id: eventId } });
  } catch (error) {
    next(error);
  }
});

judgeAuthRouter.post('/logout', async (req, res) => {
  clearRefreshCookie(res);
  res.json({ message: 'Sesión cerrada.' });
});
