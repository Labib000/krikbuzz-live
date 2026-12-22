import { createServer } from 'node:http';
import { HttpLlm } from './ai/llm.js';
import { createApp } from './app.js';
import { seedAdmin } from './auth/seedAdmin.js';
import { loadConfig } from './config.js';
import { createDb } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { logger } from './lib/logger.js';
import { createRedis } from './lib/redis.js';
import { Simulator } from './sim/runner.js';
import { MatchHub } from './ws/hub.js';

const config = loadConfig();
const { pool, db } = createDb(config.DATABASE_URL);
await runMigrations(pool);
await seedAdmin(db, config.ADMIN_EMAIL, config.ADMIN_PASSWORD);
const redis = createRedis(config.REDIS_URL);
const simulator = new Simulator(db, redis, 'demo');
await simulator.start();

const llm = new HttpLlm({ gemini: config.GEMINI_API_KEY, groq: config.GROQ_API_KEY });
if (!config.GEMINI_API_KEY || !config.GROQ_API_KEY) logger.warn('an AI key is missing; some AI features will use fallbacks');

const server = createServer(createApp({ db, redis, jwtSecret: config.JWT_SECRET, llm }));
// The WebSocket hub shares this HTTP server, on /ws.
const subscriber = createRedis(config.REDIS_URL);
const hub = new MatchHub(db, subscriber);
await hub.start(server);
server.listen(config.PORT, () => logger.info(`server listening on port ${config.PORT}`));

// Railway sends SIGTERM before replacing the server on each deploy.
let shuttingDown = false;
async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`${signal} received, shutting down`);
  // If something hangs, exit anyway.
  setTimeout(() => process.exit(1), 5000).unref();
  // First, so another instance can take over bowling straight away.
  await simulator.stop();
  await hub.close();
  await new Promise((resolve) => server.close(resolve));
  redis.disconnect();
  subscriber.disconnect();
  await pool.end();
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
