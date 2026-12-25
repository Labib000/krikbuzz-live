import { createServer, type Server } from 'node:http';
import type { NextFunction, Request, Response } from 'express';
import { collectDefaultMetrics, Counter, Gauge, Histogram, register } from 'prom-client';
import { logger } from './logger.js';

// Counts what the server does. Prometheus reads the totals every few seconds and Grafana draws them.
// A counter only goes up, a gauge goes up and down, a histogram sorts measurements into buckets of time.
// Labels must have few different values, and never anything personal: no addresses, names or messages.

collectDefaultMetrics(); // CPU, memory and event loop delay.

export const fansConnected = new Gauge({
  name: 'krikbuzz_fans_connected',
  help: 'Fans connected to this server over WebSocket',
});

export const ballDelay = new Histogram({
  name: 'krikbuzz_ball_delay_seconds',
  help: 'From the moment a ball is bowled until this server has sent it to its fans',
  // The brief allows 1 s, so most of the detail is below that.
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 0.75, 1, 2.5, 5],
});

export const ballsReplayed = new Counter({
  name: 'krikbuzz_balls_replayed_total',
  help: 'Older balls sent to fans who just connected or came back',
});

export const ballsBowled = new Counter({
  name: 'krikbuzz_balls_bowled_total',
  help: 'Balls bowled by this server',
  labelNames: ['commentary'],
});
// Start at 0. Otherwise the first ball would create the line at 1, and Prometheus can't see that as a rise.
for (const commentary of ['ai', 'template']) ballsBowled.inc({ commentary }, 0);

export const aiCallSeconds = new Histogram({
  name: 'krikbuzz_ai_call_seconds',
  help: 'Time each AI call took, by model and result',
  labelNames: ['model', 'result'],
  buckets: [0.25, 0.5, 1, 1.5, 2, 3, 5, 7, 10],
});

const requestSeconds = new Histogram({
  name: 'krikbuzz_http_request_seconds',
  help: 'Time each request took, by method, route and status',
  labelNames: ['method', 'route', 'status'],
});

/** Measures every request, from its arrival until the answer has been sent. */
export function measureRequests(req: Request, res: Response, next: NextFunction) {
  const stopTimer = requestSeconds.startTimer();
  res.on('finish', () => stopTimer({ method: req.method, route: routeName(req), status: res.statusCode }));
  next();
}

/** The pattern, such as /api/matches/:id/chat, not the real address: that would make a new line for every id. */
function routeName(req: Request): string {
  const pattern = (req.route as { path: string } | undefined)?.path;
  if (pattern === undefined) return req.originalUrl.startsWith('/api') ? 'unknown API route' : 'website';
  if (pattern.startsWith('/api')) return pattern;
  // The routers sit at /api/auth and /api/matches. req.baseUrl is already empty again after an error.
  const router = req.originalUrl.split(/[/?]/, 3).join('/').toLowerCase();
  return (router + pattern).replace(/\/$/, '');
}

/**
 * Serves the numbers on their own port, so the public site never has them. Only this computer can
 * connect. The match matters more than its charts: if the port is taken, we go on without them.
 */
export function startMetricsServer(port: number): Server {
  const server = createServer((req, res) => {
    if (req.url !== '/metrics') {
      res.writeHead(404).end();
      return;
    }
    register.metrics().then(
      (text) => res.writeHead(200, { 'Content-Type': register.contentType }).end(text),
      (err: unknown) => {
        logger.warn({ err }, 'could not collect metrics');
        res.writeHead(500).end();
      },
    );
  });
  server.on('error', (err) => logger.warn({ err }, 'metrics are not available'));
  server.listen(port, '127.0.0.1', () => logger.info(`metrics on http://localhost:${port}/metrics`));
  return server;
}
