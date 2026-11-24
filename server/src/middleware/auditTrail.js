import { AuditLog } from '../models/AuditLog.js';
import { Modelist } from '../models/Modelist.js';

// Sesiones puras (login/refresh/logout) no aportan al rastro de cambios — solo ruido.
const IGNORED_PATHS = new Set([
  '/api/modelist-auth/login',
  '/api/modelist-auth/refresh',
  '/api/modelist-auth/logout',
  '/api/judge-auth/login',
  '/api/judge-auth/refresh',
  '/api/judge-auth/logout',
]);

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

async function resolveActorName(modelistId) {
  const modelist = await Modelist.findById(modelistId).select('name email systemRole').lean();
  return modelist || {};
}

// Registra automáticamente toda mutación exitosa bajo /api.
// Si el handler ya escribió una entrada semántica (logAudit marca res.locals.auditLogged), se omite el duplicado.
export function auditTrail(req, res, next) {
  if (!WRITE_METHODS.has(req.method) || IGNORED_PATHS.has(req.originalUrl.split('?')[0])) {
    return next();
  }

  res.on('finish', () => {
    if (res.locals.auditLogged || res.statusCode >= 400) return;

    (async () => {
      const user = req.user;
      let actor;

      if (user?.modelist) {
        const profile = user.name ? {} : await resolveActorName(user.modelist);
        actor = {
          id: user.modelist,
          name: user.name || profile.name || '—',
          email: user.email || profile.email || '—',
          systemRole: user.systemRole || profile.systemRole || user.role || '—',
        };
      } else {
        actor = { id: req.user?.modelist || req.user?.sub || '000000000000000000000000', name: 'Público', email: '—', systemRole: 'anon' };
      }

      await AuditLog.create({
        actor,
        type: 'request',
        method: req.method,
        path: req.originalUrl.split('?')[0],
        status: res.statusCode,
        ip: req.ip,
        description: `${req.method} ${req.originalUrl.split('?')[0]} → ${res.statusCode}`,
      });
    })().catch(() => { /* audit failures must never break the main operation */ });
  });

  next();
}
