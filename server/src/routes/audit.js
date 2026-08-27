import express from 'express';
import { requireAuth, requireRole, requireSystemRole } from '../middleware/auth.js';
import { AuditLog } from '../models/AuditLog.js';

export const auditRouter = express.Router();

auditRouter.get('/', requireAuth, requireRole('modelist'), requireSystemRole('admin'), async (req, res, next) => {
  try {
    const logs = await AuditLog.find().sort('-createdAt').limit(500);
    res.json(logs);
  } catch (error) {
    next(error);
  }
});
