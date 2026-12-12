import bcrypt from 'bcryptjs';
import express from 'express';
import { requireAuth, requireRole, requireStaff, requireSystemRole } from '../middleware/auth.js';
import { Modelist } from '../models/Modelist.js';
import { buildChangeDescription, logAudit } from '../utils/audit.js';
import { sendPasswordResetEmail, emailEnabled } from '../utils/email.js';
import { issueEmailToken } from '../utils/emailTokens.js';
import { parseDateOnly } from '../utils/dates.js';

export const modelistsRouter = express.Router();

const SYSTEM_ROLE_RANK = { super_admin: 3, admin: 2, event_admin: 1, modelist: 0 };
const PUBLIC_FIELDS = 'name email phone city state country club birthDate systemRole';

modelistsRouter.get('/', requireAuth, requireRole('modelist'), requireStaff(), async (req, res, next) => {
  try {
    const modelists = await Modelist.find().select(PUBLIC_FIELDS).sort('name');
    res.json(modelists);
  } catch (error) {
    next(error);
  }
});

const MODELIST_WRITE_FIELDS = ['name', 'email', 'phone', 'city', 'state', 'country', 'club', 'birthDate'];

modelistsRouter.post('/', requireAuth, requireRole('modelist'), requireStaff(), async (req, res, next) => {
  try {
    // Solo campos de perfil — nunca systemRole/passwordHash/emailVerified via este endpoint.
    const data = Object.fromEntries(
      MODELIST_WRITE_FIELDS.filter((f) => req.body[f] !== undefined).map((f) => [f, req.body[f]])
    );
    if (data.birthDate) data.birthDate = parseDateOnly(data.birthDate);
    const modelist = await Modelist.findOneAndUpdate(
      { email: data.email },
      { ...data, email: data.email || undefined, phone: data.phone || undefined },
      { new: true, upsert: true }
    ).select(PUBLIC_FIELDS);
    res.status(201).json(modelist);
  } catch (error) {
    next(error);
  }
});

modelistsRouter.post('/:modelistId/password-reset-email', requireAuth, requireRole('modelist'), requireSystemRole('super_admin'), async (req, res, next) => {
  try {
    const target = await Modelist.findById(req.params.modelistId).select('name email');

    if (!target) {
      return res.status(404).json({ message: 'Modelista no encontrado.' });
    }
    if (!target.email) {
      return res.status(400).json({ message: 'Este modelista no tiene correo registrado — usa la asignación manual.' });
    }

    const resetToken = await issueEmailToken(target._id, 'reset-password', 60 * 60 * 1000);
    const { sent } = await sendPasswordResetEmail(target, resetToken);

    await logAudit(req.user, `usuario ${target._id} ${target.email} campos: passwordResetEmail valores: [enviado por super_admin]`, req);

    res.json({
      message: sent
        ? `Correo de restablecimiento enviado a ${target.email}.`
        : `SMTP no configurado — el enlace de restablecimiento se imprimió en la consola del servidor.`,
    });
  } catch (error) {
    next(error);
  }
});

modelistsRouter.patch('/:modelistId/password', requireAuth, requireRole('modelist'), requireSystemRole('super_admin'), async (req, res, next) => {
  try {
    if (!req.body.newPassword || req.body.newPassword.length < 8) {
      return res.status(400).json({ message: 'La nueva contraseña debe tener al menos 8 caracteres.' });
    }

    const target = await Modelist.findById(req.params.modelistId).select('name email systemRole');

    if (!target) {
      return res.status(404).json({ message: 'Modelista no encontrado.' });
    }

    const passwordHash = await bcrypt.hash(req.body.newPassword, 12);
    await Modelist.findByIdAndUpdate(req.params.modelistId, { passwordHash });

    await logAudit(req.user, `usuario ${target._id} ${target.email} campos: passwordHash valores: [reseteada por super_admin]`, req);

    res.json({ message: `Contraseña de ${target.name} actualizada correctamente.` });
  } catch (error) {
    next(error);
  }
});

modelistsRouter.patch('/:modelistId', requireAuth, requireRole('modelist'), requireSystemRole('admin'), async (req, res, next) => {
  try {
    const actorRank = SYSTEM_ROLE_RANK[req.user.systemRole] ?? -1;
    const target = await Modelist.findById(req.params.modelistId).select(PUBLIC_FIELDS);

    if (!target) {
      return res.status(404).json({ message: 'Modelista no encontrado.' });
    }

    const targetRank = SYSTEM_ROLE_RANK[target.systemRole] ?? 0;

    if (actorRank < SYSTEM_ROLE_RANK.super_admin && targetRank >= SYSTEM_ROLE_RANK.super_admin) {
      return res.status(403).json({ message: 'Solo un Super Admin puede modificar a otro Super Admin.' });
    }

    const { systemRole, ...profileFields } = req.body;
    const update = { ...profileFields };
    if (update.birthDate !== undefined) update.birthDate = update.birthDate ? parseDateOnly(update.birthDate) : null;

    if (systemRole !== undefined) {
      const newRank = SYSTEM_ROLE_RANK[systemRole] ?? -1;

      if (!Object.keys(SYSTEM_ROLE_RANK).includes(systemRole)) {
        return res.status(400).json({ message: 'Rol de sistema inválido.' });
      }

      if (actorRank < SYSTEM_ROLE_RANK.super_admin && newRank >= SYSTEM_ROLE_RANK.super_admin) {
        return res.status(403).json({ message: 'Solo un Super Admin puede otorgar el rol de Super Admin.' });
      }

      update.systemRole = systemRole;
    }

    const before = target.toObject();
    const updated = await Modelist.findByIdAndUpdate(
      req.params.modelistId,
      update,
      { new: true, runValidators: true }
    ).select(PUBLIC_FIELDS);

    const desc = buildChangeDescription(
      'usuario',
      `${target._id} ${target.email}`,
      before,
      updated.toObject()
    );

    if (desc) {
      await logAudit(req.user, desc, req);
    }

    res.json(updated);
  } catch (error) {
    if (error.code === 11000) {
      const field = Object.keys(error.keyPattern || {})[0];
      return res.status(409).json({ message: field === 'email' ? 'Ya existe una cuenta con este correo electrónico.' : 'Ya existe una cuenta con estos datos.' });
    }
    next(error);
  }
});
