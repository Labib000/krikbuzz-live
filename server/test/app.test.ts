import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createDb } from '../src/db/client.js';
import { createRedis } from '../src/lib/redis.js';
import { TEST_DATABASE_URL, TEST_REDIS_URL } from './test-db.js';
import { errorForLog } from '../src/lib/logger.js';
import { noAi } from './fake-llm.js';

const { db } = createDb(TEST_DATABASE_URL);
const redis = createRedis(TEST_REDIS_URL);

let clientDir: string;
let app: ReturnType<typeof createApp>;

beforeAll(() => {
  clientDir = mkdtempSync(path.join(tmpdir(), 'krikbuzz-client-'));
  mkdirSync(path.join(clientDir, 'assets'));
  writeFileSync(path.join(clientDir, 'index.html'), '<h1>site</h1>');
  writeFileSync(path.join(clientDir, 'assets', 'app-abc.js'), 'let a');
  writeFileSync(path.join(clientDir, 'sw.js'), 'let b');
  writeFileSync(path.join(clientDir, 'manifest.webmanifest'), '{}');
  app = createApp({ db, redis, llm: noAi, jwtSecret: 'x'.repeat(32), clientDir });
});
afterAll(() => {
  redis.disconnect();
  rmSync(clientDir, { recursive: true });
});

describe('website', () => {
  it.each(['/', '/login'])('serves the page at %s without long caching', async (url) => {
    const res = await request(app).get(url).set('Accept', 'text/html');
    expect(res.status).toBe(200);
    expect(res.text).toContain('site');
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('caches hashed assets forever', async () => {
    const res = await request(app).get('/assets/app-abc.js');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('immutable');
  });

  // A service worker kept for long would hold fans on an old version of the site.
  it.each([
    ['/sw.js', 'javascript'],
    ['/manifest.webmanifest', 'application/manifest+json'],
  ])('serves %s with the right type and without long caching', async (url, type) => {
    const res = await request(app).get(url);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain(type);
    expect(res.headers['cache-control']).toBe('no-cache');
  });
});

describe('errors', () => {
  it.each(['/api/nope', '/ws', '/assets/old.js', '/missing.png'])('%s is a JSON 404, not the page', async (url) => {
    const res = await request(app).get(url).set('Accept', 'text/html');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Not found' });
  });

  it('answers malformed JSON with 400', async () => {
    const res = await request(app).post('/api/x').set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Bad request' });
  });

  // Postgres refuses this character. Before, that was a 500.
  it('answers a NUL character with 400', async () => {
    const address = await request(app).get('/api/matches/a%00b');
    const name = await request(app)
      .post('/api/auth/signup')
      .send({ email: 'nul@example.com', password: 'secret1', name: 'a\u0000b' });
    expect([address.status, name.status]).toEqual([400, 400]);
    expect(name.body).toEqual({ error: 'Bad request' });
  });

  it('keeps the values of a failed query out of the log', async () => {
    const failed: unknown = await db.execute(sql`select ${'fan@example.com'}::text, 1 / 0`).catch((err: unknown) => err);
    const logged = JSON.stringify(errorForLog(failed as Error));
    expect(logged).toContain('division by zero');
    expect(logged).not.toContain('fan@example.com');
  });
});
