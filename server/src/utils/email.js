import nodemailer from 'nodemailer';

let transporter = null;

export function smtpEnabled() {
  return !!process.env.SMTP_HOST;
}

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  }
  return transporter;
}

// CLIENT_ORIGIN puede ser lista separada por comas — para links se usa la primera.
function clientBase() {
  return (process.env.CLIENT_ORIGIN || 'http://localhost:5173').split(',')[0].trim();
}

export async function sendMail({ to, subject, text, html }) {
  if (!smtpEnabled()) {
    // Dev sin SMTP: el contenido del correo va a la consola del server.
    console.log(`[email:dev] to=${to} subject="${subject}"\n${text}`);
    return { sent: false };
  }
  await getTransporter().sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to,
    subject,
    text,
    html,
  });
  return { sent: true };
}

export async function sendVerificationEmail(modelist, token) {
  const url = `${clientBase()}/verify-email?token=${token}`;
  const text = `Hola ${modelist.name},

Confirma tu correo electrónico para completar tu cuenta de modelista:
${url}

El enlace caduca en 24 horas. Si no creaste esta cuenta puedes ignorar este correo.`;
  return sendMail({
    to: modelist.email,
    subject: 'Confirma tu correo — Jueceo de Modelismo',
    text,
    html: `<p>Hola ${modelist.name},</p><p>Confirma tu correo electrónico para completar tu cuenta de modelista:</p><p><a href="${url}">${url}</a></p><p style="color:#666;font-size:0.9em">El enlace caduca en 24 horas. Si no creaste esta cuenta puedes ignorar este correo.</p>`,
  });
}

export async function sendPasswordResetEmail(modelist, token) {
  const url = `${clientBase()}/reset-password?token=${token}`;
  const text = `Hola ${modelist.name},

Recibimos una solicitud para restablecer la contraseña de tu cuenta de modelista:
${url}

El enlace caduca en 1 hora y solo puede usarse una vez. Si no solicitaste el cambio, ignora este correo — tu contraseña sigue igual.`;
  return sendMail({
    to: modelist.email,
    subject: 'Restablecer contraseña — Jueceo de Modelismo',
    text,
    html: `<p>Hola ${modelist.name},</p><p>Recibimos una solicitud para restablecer la contraseña de tu cuenta de modelista:</p><p><a href="${url}">${url}</a></p><p style="color:#666;font-size:0.9em">El enlace caduca en 1 hora y solo puede usarse una vez. Si no solicitaste el cambio, ignora este correo — tu contraseña sigue igual.</p>`,
  });
}
