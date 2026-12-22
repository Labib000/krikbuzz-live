import { createServer } from 'node:http';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { logger } from './lib/logger.js';

const config = loadConfig();
const { pool } = createDb(config.DATABASE_URL);
await runMigrations(pool);

// The WebSocket hub will attach to this same HTTP server on /ws.
const server = createServer(createApp());
server.listen(config.PORT, () => logger.info(`server listening on port ${config.PORT}`));

// Railway sends SIGTERM before replacing the server on each deploy.
let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`${signal} received, shutting down`);
  // If something hangs, exit anyway.
  setTimeout(() => process.exit(1), 5000).unref();
  await new Promise((resolve) => server.close(resolve));
  await pool.end();
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
