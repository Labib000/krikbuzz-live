import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { register } from 'prom-client';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { HttpLlm } from '../src/ai/llm.js';
import { createApp } from '../src/app.js';
import { createDb } from '../src/db/client.js';
import { startMetricsServer } from '../src/lib/metrics.js';
import { createRedis } from '../src/lib/redis.js';
import { noAi } from './fake-llm.js';
import { TEST_DATABASE_URL, TEST_REDIS_URL } from './test-db.js';

const { pool, db } = createDb(TEST_DATABASE_URL);
const redis = createRedis(TEST_REDIS_URL);
const app = createApp({ db, redis, llm: noAi, jwtSecret: 'x'.repeat(32) });

beforeEach(() => register.resetMetrics());
afterAll(async () => {
  redis.disconnect();
  await pool.end();
});

/** How often something was measured, as "GET /route 200" → 1. */
async function counts(name: string, ...labels: string[]) {
  const { values } = await register.getSingleMetric(name)!.get();
  const totals = values.filter((value) => 'metricName' in value && value.metricName === `${name}_count`);
  return Object.fromEntries(totals.map((total) => [labels.map((label) => (total.labels as Record<string, unknown>)[label]).join(' '), total.value]));
}

describe('request metrics', () => {
  it('uses the route pattern, also when the request fails', async () => {
    await request(app).get('/api/health').expect(200);
    await request(app).get('/api/matches').expect(200);
    await request(app).get('/api/matches/no-such-match?x=1').expect(404);
    await request(app).get('/api/matches/another-one').expect(404);
    await request(app).post('/api/matches/secret-id/chat').send({ text: 'hi' }).expect(401);
    await request(app).post('/api/auth/login').send({}).expect(400);
    await request(app).get('/api/private@example.com').expect(404);
    expect(await counts('krikbuzz_http_request_seconds', 'method', 'route', 'status')).toEqual({
      'GET /api/health 200': 1,
      'GET /api/matches 200': 1,
      'GET /api/matches/:id 404': 2,
      'POST /api/matches/:id/chat 401': 1,
      'POST /api/auth/login 400': 1,
      'GET unknown API route 404': 1,
    });
  });
});

describe('AI metrics', () => {
  it('counts each call by model and result', async () => {
    const replies = [
      new Response('', { status: 429 }),
      new Response('', { status: 500 }),
      Response.json({ choices: [{ message: { content: '{"ok":true}' } }] }),
    ];
    const llm = new HttpLlm({ groq: 'k' }, (async () => replies.shift()!) as typeof fetch);
    const models = ['a', 'b', 'c'].map((id) => ({ provider: 'groq' as const, id }));
    await llm.generateJson({ models, system: '', user: '', schema: z.object({ ok: z.boolean() }), timeoutMs: 500, attemptMs: 500 });
    expect(await counts('krikbuzz_ai_call_seconds', 'model', 'result')).toEqual({ 'a rate_limited': 1, 'b failed': 1, 'c ok': 1 });
  });
});

describe('the metrics server', () => {
  it('is the only place that shows the numbers', async () => {
    const server = startMetricsServer(0);
    await once(server, 'listening');
    const { address, port } = server.address() as AddressInfo;
    expect(address).toBe('127.0.0.1');

    const own = await request(`http://127.0.0.1:${port}`).get('/metrics').expect(200);
    expect(own.text).toContain('krikbuzz_fans_connected');
    await request(`http://127.0.0.1:${port}`).get('/').expect(404);
    for (const url of ['/metrics', '/api/metrics']) {
      expect((await request(app).get(url)).text).not.toContain('krikbuzz_fans_connected');
    }
    server.close();
  });

  it('a port that is taken does not stop the server', async () => {
    const first = startMetricsServer(0);
    await once(first, 'listening');
    const second = startMetricsServer((first.address() as AddressInfo).port);
    await once(second, 'error');
    first.close();
  });
});
