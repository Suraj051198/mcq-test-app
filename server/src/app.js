import express from 'express';
import cors from 'cors';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/error.js';
import authRoutes from './routes/auth.js';
import adminRoutes from './routes/admin.js';
import testRoutes from './routes/test.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1); // Render runs the app behind a proxy
  app.use(cors({ origin: env.clientUrls }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/test', testRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
