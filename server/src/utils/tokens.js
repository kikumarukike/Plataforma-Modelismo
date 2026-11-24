import crypto from 'crypto';

export function createPublicCode(prefix = 'MDL') {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

// Código visible para el usuario: PREFIJO-0001 (secuencial por evento).
export function sequentialCode(prefix, n) {
  return `${prefix}-${String(n).padStart(4, '0')}`;
}

// Código de modelista por evento: PREFIJO-M001 (denota modelista, anónimo para el juez).
export function sequentialModelistCode(prefix, n) {
  return `${prefix}-M${String(n).padStart(3, '0')}`;
}
