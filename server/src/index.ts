import { createServer } from 'node:http';
import { DAILY_CALLS, type DailyCalls } from './ai/budget.js';
import { Commentator } from './ai/commentator.js';
import { HttpLlm } from './ai/llm.js';
import { Summariser } from './ai/summary.js';
import { createApp } from './app.js';
import { seedAdmin } from './auth/seedAdmin.js';
import { seedDemoFan } from './auth/seedDemoFan.js';
import { loadConfig } from './config.js';
import { createDb } from './db/client.js';
import { runMigrations } from './db/migrate.js';
import { logger } from './lib/logger.js';
import { startMetricsServer } from './lib/metrics.js';
import { createRedis } from './lib/redis.js';
import { Simulator } from './sim/runner.js';
import { MatchHub } from './ws/hub.js';

const config = loadConfig();
const { pool, db } = createDb(config.DATABASE_URL);
await runMigrations(pool);
await seedAdmin(db, config.ADMIN_EMAIL, config.ADMIN_PASSWORD);
await seedDemoFan(db);
const redis = createRedis(config.REDIS_URL);
const llm = new HttpLlm({ gemini: config.GEMINI_API_KEY, groq: config.GROQ_API_KEY });
if (!config.GEMINI_API_KEY || !config.GROQ_API_KEY) logger.warn('an AI key is missing; some AI features will use fallbacks');

// Your computer and the live site share one free quota, so development only gets a small part.
const isLive = config.NODE_ENV === 'production';
const dailyCalls: DailyCalls = isLive ? { ...DAILY_CALLS } : { ...DAILY_CALLS, commentary: 20, summary: 5 };
if (config.COMMENTARY_DAILY_CALLS !== undefined) dailyCalls.commentary = config.COMMENTARY_DAILY_CALLS;
const commentator = new Commentator(db, redis, llm, 'demo', dailyCalls.commentary);
const summariser = new Summariser(db, redis, llm, 'demo', dailyCalls.summary);
const simulator = new Simulator(db, redis, 'demo', undefined, commentator, summariser);
await simulator.start();

const server = createServer(createApp({ db, redis, jwtSecret: config.JWT_SECRET, llm, commentator, dailyCalls }));
// Railway's proxy reuses its connections to us and drops them after 60 s without a request. Node's default is
// only 5 s, so a request could arrive on a connection we are just closing, and the fan would get a 502.
server.keepAliveTimeout = 65_000;
// The WebSocket hub shares this HTTP server, on /ws.
const subscriber = createRedis(config.REDIS_URL);
const hub = new MatchHub(db, subscriber, redis);
await hub.start(server);
server.listen(config.PORT, () => logger.info(`server listening on port ${config.PORT}`));

const metricsServer = config.METRICS_PORT ? startMetricsServer(config.METRICS_PORT) : null;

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
  metricsServer?.close();
  await hub.close();
  await new Promise((resolve) => server.close(resolve));
  redis.disconnect();
  subscriber.disconnect();
  await pool.end();
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
