import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import type { BallMessage, MatchEvent } from '@krikbuzz/shared';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { ballsAfter } from '../src/db/balls.js';
import { createDb } from '../src/db/client.js';
import { createRedis } from '../src/lib/redis.js';
import { LeaderLock } from '../src/sim/leaderLock.js';
import { matchChannel } from '../src/sim/publish.js';
import { Simulator } from '../src/sim/runner.js';
import { TEST_DATABASE_URL, TEST_REDIS_URL } from './test-db.js';

const { pool, db } = createDb(TEST_DATABASE_URL);
const redis = createRedis(TEST_REDIS_URL);
const running: Simulator[] = [];

async function startSimulator(matchId: string) {
  const simulator = new Simulator(db, redis, matchId, 50);
  running.push(simulator);
  await simulator.start();
  return simulator;
}
async function storedBalls(matchId: string) {
  const all: BallMessage[] = [];
  for await (const batch of ballsAfter(db, matchId, 0)) all.push(...batch);
  return all;
}
const oneTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

afterEach(async () => {
  await Promise.all(running.splice(0).map((s) => s.stop()));
});
afterAll(async () => {
  // Later test files expect only the demo match.
  await pool.query(`DELETE FROM balls WHERE match_id LIKE 'test-%'`);
  await pool.query(`DELETE FROM matches WHERE id LIKE 'test-%'`);
  redis.disconnect();
  await pool.end();
});

describe('Simulator', () => {
  it('publishes exactly the balls it stores', async () => {
    const matchId = `test-${randomUUID()}`;
    const subscriber = createRedis(TEST_REDIS_URL);
    const published: BallMessage[] = [];
    subscriber.on('message', (_channel, text) => {
      const event = JSON.parse(text) as MatchEvent;
      if (event.type === 'ball') published.push(event);
    });
    await subscriber.subscribe(matchChannel(matchId));

    const simulator = await startSimulator(matchId);
    await sleep(400);
    await simulator.stop();
    await sleep(50);

    expect(published.length).toBeGreaterThan(3);
    expect(published).toEqual(await storedBalls(matchId));
    subscriber.disconnect();
  });

  it('with two instances only one bowls, and the other takes over with no gap in seq', async () => {
    const matchId = `test-${randomUUID()}`;
    const first = await startSimulator(matchId);
    await sleep(50);
    await startSimulator(matchId);
    await sleep(350);
    await first.stop();
    const before = (await storedBalls(matchId)).length;
    // Two bowlers would have stored about twice as many (one ball per 50 ms).
    expect(before).toBeLessThanOrEqual(11);

    await sleep(900);
    const after = await storedBalls(matchId);
    expect(after.length).toBeGreaterThan(before);
    expect(after.map((b) => b.seq)).toEqual(oneTo(after.length));
  });
});

describe('LeaderLock', () => {
  it('belongs to one holder until it is released or expires', async () => {
    const key = `test-lock:${randomUUID()}`;
    const a = new LeaderLock(redis, key, 150);
    const b = new LeaderLock(redis, key, 150);
    expect(await a.hold()).toBe(true);
    expect(await a.hold()).toBe(true);
    expect(await b.hold()).toBe(false);
    await b.release(); // Not b's lock, so this does nothing.
    expect(await b.hold()).toBe(false);
    await a.release();
    expect(await b.hold()).toBe(true);
    await sleep(200); // b "crashed" without releasing.
    expect(await a.hold()).toBe(true);
    await a.release();
  });
});
