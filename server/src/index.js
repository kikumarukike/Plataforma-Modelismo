import cookieParser from 'cookie-parser';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { connectDb } from './config/db.js';
import { eventsRouter } from './routes/events.js';
import { judgeRouter } from './routes/judge.js';
import { judgeAuthRouter } from './routes/judgeAuth.js';
import { auditRouter } from './routes/audit.js';
import { modelistAuthRouter } from './routes/modelistAuth.js';
import { modelistsRouter } from './routes/modelists.js';
import { seedSuperAdmin } from './utils/seedAdmin.js';

dotenv.config();

const app = express();
const port = process.env.PORT || 4000;

app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173', credentials: true }));
app.use(express.json());
app.use(cookieParser());
app.use(morgan('dev'));

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/modelists', modelistsRouter);
app.use('/api/events', eventsRouter);
app.use('/api/judge-auth', judgeAuthRouter);
app.use('/api/judge', judgeRouter);
app.use('/api/modelist-auth', modelistAuthRouter);
app.use('/api/audit', auditRouter);

app.use((error, req, res, next) => {
  console.error(error);
  res.status(error.status || 500).json({ message: error.message || 'Unexpected server error.' });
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
