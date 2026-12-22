import cors from 'cors';
import express from 'express';
import helmet from 'helmet';

// The Express app on its own, so tests can use it without opening a port.
export function createApp() {
  const app = express();
  app.use(helmet());
  app.use(cors({ origin: process.env.CORS_ORIGIN ?? true }));
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  return app;
}
