import { AuditLog } from '../models/AuditLog.js';

export async function logAudit(actor, description, req) {
  try {
    if (req?.res) req.res.locals.auditLogged = true;
    await AuditLog.create({
      actor: {
        id: actor.modelist,
        name: actor.name || '—',
        email: actor.email || '—',
        systemRole: actor.systemRole || 'modelist',
      },
      description,
    });
  } catch {
    // audit failures must never break the main operation
  }
}

export function buildChangeDescription(entityType, entityRef, before, after) {
  const IGNORED = ['updatedAt', 'createdAt', '__v', '_id', 'passwordHash'];
  const fields = [];
  const newValues = [];

  for (const key of Object.keys(after)) {
    if (IGNORED.includes(key)) continue;
    const prev = String(before[key] ?? '');
    const next = String(after[key] ?? '');
    if (prev !== next) {
      fields.push(key);
      newValues.push(next);
    }
  }

  if (!fields.length) return null;
  return `${entityType} ${entityRef} campos: ${fields.join(';')} valores: ${newValues.join(';')}`;
}
