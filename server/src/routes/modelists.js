import bcrypt from 'bcryptjs';
import express from 'express';
import { requireAuth, requireRole, requireSystemRole } from '../middleware/auth.js';
import { Modelist } from '../models/Modelist.js';
import { buildChangeDescription, logAudit } from '../utils/audit.js';

export const modelistsRouter = express.Router();

const SYSTEM_ROLE_RANK = { super_admin: 2, admin: 1, modelist: 0 };
const PUBLIC_FIELDS = 'name email phone city state country club systemRole';

modelistsRouter.get('/', async (req, res, next) => {
  try {
    const modelists = await Modelist.find().select(PUBLIC_FIELDS).sort('name');
    res.json(modelists);
  } catch (error) {
    next(error);
  }
});

modelistsRouter.post('/', async (req, res, next) => {
  try {
    const modelist = await Modelist.findOneAndUpdate(
      { email: req.body.email },
      { ...req.body, email: req.body.email || undefined, phone: req.body.phone || undefined },
      { new: true, upsert: true }
    ).select(PUBLIC_FIELDS);
    res.status(201).json(modelist);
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

    await logAudit(req.user, `usuario ${target._id} ${target.email} campos: passwordHash valores: [reseteada por super_admin]`);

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
      await logAudit(req.user, desc);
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
