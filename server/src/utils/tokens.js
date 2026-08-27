import crypto from 'crypto';

export function createPublicCode(prefix = 'MDL') {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}
