import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import type { Redis } from 'ioredis';
import { DAILY_CALLS, type DailyCalls } from './ai/budget.js';
import type { Commentator } from './ai/commentator.js';
import type { Llm } from './ai/llm.js';
import type { Db } from './db/client.js';
import { measureRequests } from './lib/metrics.js';
import { apiNotFound, errorHandler } from './middleware/errors.js';
import { createAdminRouter } from './routes/admin.js';
import { createAskRouter } from './routes/ask.js';
import { createAuthRouter } from './routes/auth.js';
import { createChatRouter } from './routes/chat.js';
import { createMatchesRouter } from './routes/matches.js';

// Works from both src/ (dev) and dist/ (production): each is one level inside server/.
const DEFAULT_CLIENT_DIR = fileURLToPath(new URL('../../client/dist', import.meta.url));

export interface AppDeps {
  db: Db;
  redis: Redis;
  jwtSecret: string;
  llm: Llm;
  commentator?: Commentator;
  /** The AI limits this server uses, to show them on the admin overview. */
  dailyCalls?: DailyCalls;
  clientDir?: string;
}

// The Express app on its own, so tests can use it without opening a port.
export function createApp({
  db,
  redis,
  jwtSecret,
  llm,
  commentator,
  dailyCalls = DAILY_CALLS,
  clientDir = DEFAULT_CLIENT_DIR,
}: AppDeps) {
  const app = express();
  // Railway puts one proxy in front of us; trust it so req.ip is the fan's address.
  app.set('trust proxy', 1);
  // First, so the time of everything below is included.
  app.use(measureRequests);
  app.use(
    helmet({
      contentSecurityPolicy: {
        // Some browsers don't count wss:// as 'self', so WebSockets are allowed explicitly.
        directives: { 'connect-src': ["'self'", 'ws:', 'wss:'] },
      },
    }),
  );
  // Sends text such as our JavaScript at about a third of its size.
  app.use(compression());
  // Any origin may call the API: auth is a Bearer token, never a cookie, so other sites can't borrow a login.
  app.use(cors());
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', createAuthRouter(db, redis, jwtSecret));
  app.use('/api/matches', createMatchesRouter(db, redis, jwtSecret, commentator));
  app.use('/api/matches', createChatRouter(db, redis, jwtSecret, llm));
  app.use('/api/matches', createAskRouter(db, redis, llm));
  app.use('/api/admin', createAdminRouter(db, redis, jwtSecret, dailyCalls));

  // Must stay after every API route and before the website fallback.
  app.use(['/api', '/ws'], apiNotFound);

  serveClient(app, clientDir);
  app.use(apiNotFound);
  app.use(errorHandler);
  return app;
}

/** Serves the built React app. In dev the folder may not exist, because Vite serves the client. */
function serveClient(app: express.Express, clientDir: string) {
  const indexHtml = path.join(clientDir, 'index.html');
  if (!existsSync(indexHtml)) return;

  // Vite puts a content hash in these file names, so they can be cached forever.
  app.use('/assets', express.static(path.join(clientDir, 'assets'), { immutable: true, maxAge: '1y' }), apiNotFound);
  // Everything else (index.html, icons) is re-checked, so a new deploy shows up at once.
  app.use(express.static(clientDir, { setHeaders: (res) => res.setHeader('Cache-Control', 'no-cache') }));

  // Pages such as /login exist only in React Router, so page requests all get index.html.
  app.use((req, res, next) => {
    if (req.method !== 'GET' || !req.accepts('html') || path.extname(req.path)) return next();
    res.set('Cache-Control', 'no-cache').sendFile(indexHtml);
  });
}
