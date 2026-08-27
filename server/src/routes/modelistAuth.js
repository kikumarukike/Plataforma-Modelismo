import bcrypt from 'bcryptjs';
import express from 'express';
import mongoose from 'mongoose';
import { requireAuth, requireRole, requireSystemRole } from '../middleware/auth.js';
import { Event } from '../models/Event.js';
import { Modelist } from '../models/Modelist.js';
import { clearRefreshCookie, issueRefreshToken, rotateRefreshToken, setRefreshCookie, signAccessToken } from '../utils/authTokens.js';

export const modelistAuthRouter = express.Router();

async function checkIsEventAdmin(modelistId) {
  const count = await Event.countDocuments({ 'eventAdmins.modelist': modelistId });
  return count > 0;
}

function publicModelist(modelist, isEventAdmin = false) {
  return {
    id: modelist._id,
    name: modelist.name,
    email: modelist.email,
    phone: modelist.phone,
    city: modelist.city,
    state: modelist.state,
    country: modelist.country,
    club: modelist.club,
    systemRole: modelist.systemRole,
    isEventAdmin,
  };
}

modelistAuthRouter.post('/register', async (req, res, next) => {
  try {
    const email = (req.body.email || '').toLowerCase().trim() || undefined;
    const phone = (req.body.phone || '').trim() || undefined;

    if (!email && !phone) {
      return res.status(400).json({ message: 'Se requiere al menos un correo electrónico o un número de teléfono.' });
    }
    if (!req.body.name || !req.body.password || req.body.password.length < 8) {
      return res.status(400).json({ message: 'Nombre y contraseña de al menos 8 caracteres son requeridos.' });
    }

    const [existingByEmail, existingByPhone] = await Promise.all([
      email ? Modelist.findOne({ email }).select('+passwordHash') : null,
      phone ? Modelist.findOne({ phone }).select('+passwordHash') : null,
    ]);

    if (existingByEmail?.passwordHash) {
      return res.status(409).json({ message: 'Ya existe una cuenta con este correo electrónico.' });
    }
    if (existingByPhone?.passwordHash) {
      return res.status(409).json({ message: 'Ya existe una cuenta con este número de teléfono.' });
    }
    if (existingByEmail && existingByPhone && String(existingByEmail._id) !== String(existingByPhone._id)) {
      return res.status(409).json({ message: 'El correo y el teléfono pertenecen a distintas cuentas existentes.' });
    }

    const passwordHash = await bcrypt.hash(req.body.password, 12);
    const existing = existingByEmail || existingByPhone;

    const modelist = await Modelist.findOneAndUpdate(
      { _id: existing?._id || new mongoose.Types.ObjectId() },
      { name: req.body.name, email, phone, city: req.body.city, state: req.body.state, country: req.body.country, club: req.body.club, passwordHash },
      { new: true, upsert: true, runValidators: true }
    );

    const isEventAdmin = await checkIsEventAdmin(modelist._id);
    const accessToken = signAccessToken({ role: 'modelist', modelist: modelist._id, systemRole: modelist.systemRole, name: modelist.name, email: modelist.email, isEventAdmin });
    const { token: refreshToken, expiresAt } = await issueRefreshToken('modelist', modelist._id);
    setRefreshCookie(res, refreshToken, expiresAt);

    res.status(201).json({ accessToken, refreshToken, refreshExpiresAt: expiresAt, modelist: publicModelist(modelist, isEventAdmin) });
  } catch (error) {
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern || {})[0];
      return res.status(409).json({ message: field === 'email' ? 'Ya existe una cuenta con este correo electrónico.' : field === 'phone' ? 'Ya existe una cuenta con este número de teléfono.' : 'Ya existe una cuenta con estos datos.' });
    }

    next(error);
  }
});

modelistAuthRouter.post('/login', async (req, res, next) => {
  try {
    const modelist = await Modelist.findOne({ email: req.body.email }).select('+passwordHash');

    if (!modelist?.passwordHash || !(await bcrypt.compare(req.body.password, modelist.passwordHash))) {
      return res.status(401).json({ message: 'Correo electrónico o contraseña inválidos.' });
    }

    const isEventAdmin = await checkIsEventAdmin(modelist._id);
    const accessToken = signAccessToken({ role: 'modelist', modelist: modelist._id, systemRole: modelist.systemRole, name: modelist.name, email: modelist.email, isEventAdmin });
    const { token: refreshToken, expiresAt } = await issueRefreshToken('modelist', modelist._id);
    setRefreshCookie(res, refreshToken, expiresAt);

    res.json({ accessToken, refreshToken, refreshExpiresAt: expiresAt, modelist: publicModelist(modelist, isEventAdmin) });
  } catch (error) {
    next(error);
  }
});

modelistAuthRouter.post('/refresh', async (req, res, next) => {
  try {
    const oldToken = req.cookies?.refreshToken || req.headers['x-refresh-token'] || req.body?.refreshToken;
    const rotation = await rotateRefreshToken(oldToken, res);

    if (!rotation) {
      return res.status(401).json({ message: 'Sesión expirada. Por favor inicia sesión nuevamente.' });
    }

    const modelist = await Modelist.findById(rotation.record.subject);

    if (!modelist) {
      return res.status(401).json({ message: 'Cuenta no encontrada.' });
    }

    const isEventAdmin = await checkIsEventAdmin(modelist._id);
    const accessToken = signAccessToken({ role: 'modelist', modelist: modelist._id, systemRole: modelist.systemRole, name: modelist.name, email: modelist.email, isEventAdmin });
    res.json({ accessToken, refreshToken: rotation.token, refreshExpiresAt: rotation.expiresAt, modelist: publicModelist(modelist, isEventAdmin) });
  } catch (error) {
    next(error);
  }
});

modelistAuthRouter.post('/logout', async (req, res) => {
  clearRefreshCookie(res);
  res.json({ message: 'Sesión cerrada.' });
});

modelistAuthRouter.get('/me', requireAuth, requireRole('modelist'), async (req, res, next) => {
  try {
    const modelist = await Modelist.findById(req.user.modelist);
    res.json(publicModelist(modelist));
  } catch (error) {
    next(error);
  }
});

modelistAuthRouter.patch('/me/password', requireAuth, requireRole('modelist'), async (req, res, next) => {
  try {
    const modelist = await Modelist.findById(req.user.modelist).select('+passwordHash');

    if (!modelist?.passwordHash || !(await bcrypt.compare(req.body.currentPassword, modelist.passwordHash))) {
      return res.status(401).json({ message: 'La contraseña actual es incorrecta.' });
    }

    if (!req.body.newPassword || req.body.newPassword.length < 8) {
      return res.status(400).json({ message: 'La nueva contraseña debe tener al menos 8 caracteres.' });
    }

    modelist.passwordHash = await bcrypt.hash(req.body.newPassword, 12);
    await modelist.save();

    res.json({ message: 'Contraseña actualizada correctamente.' });
  } catch (error) {
    next(error);
  }
});

modelistAuthRouter.patch('/me', requireAuth, requireRole('modelist'), async (req, res, next) => {
  try {
    const modelist = await Modelist.findByIdAndUpdate(
      req.user.modelist,
      { name: req.body.name, email: req.body.email || undefined, phone: req.body.phone || undefined, city: req.body.city, state: req.body.state, country: req.body.country, club: req.body.club },
      { new: true, runValidators: true }
    );
    res.json(publicModelist(modelist));
  } catch (error) {
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern || {})[0];
      return res.status(409).json({ message: field === 'email' ? 'Ya existe una cuenta con este correo electrónico.' : field === 'phone' ? 'Ya existe una cuenta con este número de teléfono.' : 'Ya existe una cuenta con estos datos.' });
    }

    next(error);
  }
});
