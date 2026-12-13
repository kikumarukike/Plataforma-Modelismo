import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { RefreshToken } from '../models/RefreshToken.js';

const ACCESS_TOKEN_TTL = '1h';
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export function signAccessToken(payload) {
  return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: ACCESS_TOKEN_TTL });
}

export async function issueRefreshToken(role, subject, context = {}) {
  const token = crypto.randomBytes(40).toString('hex');
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);
  await RefreshToken.create({ token, role, subject, context, expiresAt });
  return { token, expiresAt };
}

export function setRefreshCookie(res, token, expiresAt) {
  res.cookie('refreshToken', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    expires: expiresAt,
    path: '/api',
  });
}

export function clearRefreshCookie(res) {
  res.clearCookie('refreshToken', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/api' });
}

export async function rotateRefreshToken(oldToken, res, expectedRole) {
  const existing = await RefreshToken.findOne({ token: oldToken }).lean();
  if (!existing || existing.expiresAt < new Date() || (expectedRole && existing.role !== expectedRole)) {
    clearRefreshCookie(res);
    return null;
  }
  const record = await RefreshToken.findOneAndDelete({ token: oldToken });
  if (!record) {
    clearRefreshCookie(res);
    return null;
  }
  const { token, expiresAt } = await issueRefreshToken(record.role, record.subject, record.context || {});
  setRefreshCookie(res, token, expiresAt);
  return { record, token, expiresAt };
}
