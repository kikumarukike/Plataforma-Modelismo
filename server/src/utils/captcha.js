// Verificación de Cloudflare Turnstile. Si TURNSTILE_SECRET_KEY no está
// configurada (desarrollo local) la verificación pasa sin hacer nada.
const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

export function captchaEnabled() {
  return !!process.env.TURNSTILE_SECRET_KEY;
}

export async function verifyCaptcha(token, remoteIp) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (!token) return false;
  try {
    const res = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, response: token, remoteip: remoteIp }),
    });
    const data = await res.json();
    return !!data.success;
  } catch {
    return false;
  }
}
