import crypto from 'crypto';
import { EmailToken } from '../models/EmailToken.js';

const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function issueEmailToken(subject, type = 'verify-email', ttlMs = VERIFY_TOKEN_TTL_MS) {
  // Invalida tokens previos del mismo tipo para el mismo modelista.
  await EmailToken.deleteMany({ subject, type });
  const token = crypto.randomBytes(32).toString('hex');
  await EmailToken.create({
    tokenHash: hashToken(token),
    type,
    subject,
    expiresAt: new Date(Date.now() + ttlMs),
  });
  return token;
}

export async function consumeEmailToken(token, type = 'verify-email') {
  if (!token) return null;
  const record = await EmailToken.findOne({ tokenHash: hashToken(token), type });
  if (!record || record.usedAt || record.expiresAt < new Date()) return null;
  record.usedAt = new Date();
  await record.save();
  return record;
}
