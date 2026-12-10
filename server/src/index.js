import cookieParser from 'cookie-parser';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import morgan from 'morgan';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { connectDb } from './config/db.js';
import { eventsRouter } from './routes/events.js';
import { judgeRouter } from './routes/judge.js';
import { judgeAuthRouter } from './routes/judgeAuth.js';
import { auditRouter } from './routes/audit.js';
import { auditTrail } from './middleware/auditTrail.js';
import { modelistAuthRouter } from './routes/modelistAuth.js';
import { modelistsRouter } from './routes/modelists.js';
import { seedSuperAdmin } from './utils/seedAdmin.js';

dotenv.config();

const app = express();
const port = process.env.PORT || 4000;

// Detrás de un proxy/reverse (nginx, hosting) activar TRUST_PROXY=true para IPs reales.
app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : false);

const tooMany = (req, res) => res.status(429).json({ message: 'Demasiadas solicitudes desde esta red. Espera un momento e intenta de nuevo.' });
// Límite general de la API: generoso para el tráfico legítimo del día del evento
// (varios dispositivos pueden compartir la misma IP del local), corta floods/loops.
const apiLimiter = rateLimit({
  windowMs: 60_000,
  limit: Number(process.env.RATE_LIMIT_API_MAX || 1200),
  standardHeaders: true,
  legacyHeaders: false,
  handler: tooMany,
});
// Límite estricto en autenticación: frena fuerza bruta de contraseñas y PINs de jueces.
const authLimiter = rateLimit({
  windowMs: 5 * 60_000,
  limit: Number(process.env.RATE_LIMIT_AUTH_MAX || 100),
  standardHeaders: true,
  legacyHeaders: false,
  handler: tooMany,
});

const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const isLocalOrigin = (origin) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin);
// En desarrollo también se aceptan orígenes de red local (pruebas desde móviles/tablets).
const isLanOrigin = (origin) => /^https?:\/\/(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/.test(origin);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      // Cloudflare Turnstile: script del widget + iframe del desafío.
      'script-src': ["'self'", 'https://challenges.cloudflare.com'],
      'frame-src': ["'self'", 'https://challenges.cloudflare.com'],
      'connect-src': ["'self'", 'https://challenges.cloudflare.com'],
    },
  },
}));
app.use((req, res, next) => cors({
  origin(origin, callback) {
    // Requests same-origin (SPA servida por este mismo server) siempre pasan.
    let sameOrigin = false;
    try { sameOrigin = origin && new URL(origin).host === req.headers.host; } catch { /* origin inválido */ }
    if (!origin || sameOrigin || allowedOrigins.includes(origin) || (process.env.NODE_ENV !== 'production' && (isLocalOrigin(origin) || isLanOrigin(origin)))) {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} not allowed by CORS`));
  },
  credentials: true,
})(req, res, next));
app.use(express.json());
app.use(cookieParser());
app.use(morgan('dev'));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api', apiLimiter, auditTrail);
app.use('/api/modelist-auth', authLimiter, modelistAuthRouter);
app.use('/api/judge-auth', authLimiter, judgeAuthRouter);
app.use('/api/modelists', modelistsRouter);
app.use('/api/events', eventsRouter);
app.use('/api/judge', judgeRouter);
app.use('/api/audit', auditRouter);

// Servir el build del cliente (producción o SERVE_CLIENT=true para probar local).
const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
if ((process.env.NODE_ENV === 'production' || process.env.SERVE_CLIENT === 'true') && fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use((error, req, res, next) => {
  console.error(error);
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ message: 'Datos inválidos en la solicitud.' });
  }
  const status = error.status || 500;
  res.status(status).json({ message: status < 500 ? error.message : 'Error interno del servidor.' });
});

try {
  await connectDb(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/hobby_events');
  await seedSuperAdmin();
  app.listen(port, () => console.log(`Hobby events API running on port ${port}`));
} catch (error) {
  console.error('MongoDB connection failed. Start MongoDB locally or update MONGODB_URI in server/.env.');
  console.error(error.message);
  process.exit(1);
}
