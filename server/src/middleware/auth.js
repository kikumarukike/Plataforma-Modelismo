import jwt from 'jsonwebtoken';
import { Event } from '../models/Event.js';

const SYSTEM_ROLE_RANK = { super_admin: 3, admin: 2, event_admin: 1, modelist: 0 };

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: 'Se requiere autenticación.' });
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ message: 'Token inválido o vencido.' });
  }
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      return res.status(403).json({ message: 'Permisos insuficientes.' });
    }

    next();
  };
}

export function requireSystemRole(minRole) {
  return (req, res, next) => {
    const userRank = SYSTEM_ROLE_RANK[req.user?.systemRole] ?? -1;
    const requiredRank = SYSTEM_ROLE_RANK[minRole] ?? 99;

    if (userRank < requiredRank) {
      return res.status(403).json({ message: 'Permisos insuficientes.' });
    }

    next();
  };
}

// Staff = admin/super_admin global, o admin de al menos un evento (mesa de registro).
export function requireStaff() {
  return async (req, res, next) => {
    const userRank = SYSTEM_ROLE_RANK[req.user?.systemRole] ?? -1;

    if (userRank >= SYSTEM_ROLE_RANK.admin) {
      return next();
    }

    try {
      const isEventAdmin = await Event.exists({ 'eventAdmins.modelist': req.user?.modelist, isActive: { $ne: false } });
      if (isEventAdmin) return next();
      return res.status(403).json({ message: 'Permisos insuficientes.' });
    } catch (error) {
      next(error);
    }
  };
}

export function requireEventAdmin(eventIdParam = 'eventId') {
  return async (req, res, next) => {
    const userRank = SYSTEM_ROLE_RANK[req.user?.systemRole] ?? -1;

    if (userRank >= SYSTEM_ROLE_RANK.admin) {
      return next();
    }

    try {
      const event = await Event.findById(req.params[eventIdParam]).lean();

      if (!event) {
        return res.status(404).json({ message: 'Evento no encontrado.' });
      }

      const isEventAdmin = event.eventAdmins?.some(
        (ea) => String(ea.modelist) === String(req.user?.modelist)
      );

      if (!isEventAdmin) {
        return res.status(403).json({ message: 'Permisos insuficientes para este evento.' });
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
