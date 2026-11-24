import express from 'express';
import { requireAuth, requireRole, requireSystemRole } from '../middleware/auth.js';
import { AuditLog } from '../models/AuditLog.js';

export const auditRouter = express.Router();

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

auditRouter.get('/', requireAuth, requireRole('modelist'), requireSystemRole('admin'), async (req, res, next) => {
  try {
    const { q, actor, role, method, type, from, to, before } = req.query;
    const limit = Math.min(Number(req.query.limit) || 50, 200);

    const filter = {};

    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      filter.$or = [
        { description: rx },
        { path: rx },
        { 'actor.name': rx },
        { 'actor.email': rx },
      ];
    }
    if (actor) {
      const rx = new RegExp(escapeRegex(actor), 'i');
      filter.$and = [...(filter.$and || []), { $or: [{ 'actor.name': rx }, { 'actor.email': rx }] }];
    }
    if (role) filter['actor.systemRole'] = role;
    if (method) filter.method = method;
    if (type) filter.type = type;
    if (from || to) {
      filter.createdAt = {};
      // Las fechas llegan como YYYY-MM-DD — construir en hora local, no UTC.
      if (from) {
        const [y, m, d] = from.split('-').map(Number);
        filter.createdAt.$gte = new Date(y, m - 1, d);
      }
      if (to) {
        const [y, m, d] = to.split('-').map(Number);
        filter.createdAt.$lte = new Date(y, m - 1, d, 23, 59, 59, 999);
      }
    }
    if (before) {
      const cursor = new Date(before);
      if (!isNaN(cursor)) filter.createdAt = { ...(filter.createdAt || {}), $lt: cursor };
    }

    const logs = await AuditLog.find(filter).sort('-createdAt -_id').limit(limit + 1).lean();
    const hasMore = logs.length > limit;
    if (hasMore) logs.pop();

    res.json({
      logs,
      nextCursor: hasMore ? logs[logs.length - 1]?.createdAt : null,
    });
  } catch (error) {
    next(error);
  }
});
