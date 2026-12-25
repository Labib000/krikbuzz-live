import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import type { BallMessage, MatchEvent } from '@krikbuzz/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createDb } from '../src/db/client.js';
import { createRedis } from '../src/lib/redis.js';
import { bowlNext, ensureMatch } from '../src/sim/bowlNext.js';
import { playBall } from '../src/sim/playBall.js';
import { matchChannel } from '../src/sim/publish.js';
import { fansOnline } from '../src/ws/fans.js';
import { MatchHub } from '../src/ws/hub.js';
import { TEST_DATABASE_URL, TEST_REDIS_URL } from './test-db.js';

const { pool, db } = createDb(TEST_DATABASE_URL);
const redis = createRedis(TEST_REDIS_URL);

/** One server instance: an HTTP server with its own hub. */
async function startInstance() {
  const server = createServer();
  const subscriber = createRedis(TEST_REDIS_URL);
  const hub = new MatchHub(db, subscriber, redis);
  await hub.start(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `ws://127.0.0.1:${port}`,
    async stop() {
      await hub.close();
      await new Promise((resolve) => server.close(resolve));
      subscriber.disconnect();
    },
  };
}

let one: Awaited<ReturnType<typeof startInstance>>;
let two: Awaited<ReturnType<typeof startInstance>>;

beforeAll(async () => {
  [one, two] = await Promise.all([startInstance(), startInstance()]);
});
afterAll(async () => {
  await Promise.all([one.stop(), two.stop()]);
  await pool.query(`DELETE FROM balls WHERE match_id LIKE 'test-%'`);
  await pool.query(`DELETE FROM matches WHERE id LIKE 'test-%'`);
  redis.disconnect();
  await pool.end();
});

const publish = (ball: BallMessage) => redis.publish(matchChannel(ball.matchId), JSON.stringify(ball));

async function newMatch(ballCount: number) {
  const matchId = `test-${randomUUID()}`;
  await ensureMatch(db, matchId);
  for (let i = 0; i < ballCount; i++) await bowlNext(db, matchId);
  return matchId;
}
async function bowlLive(matchId: string, count: number) {
  for (let i = 0; i < count; i++) await publish(await bowlNext(db, matchId));
}

async function connect(matchId: string, since?: number, instance = one) {
  const ws = new WebSocket(`${instance.url}/ws?matchId=${matchId}${since === undefined ? '' : `&since=${since}`}`);
  const seqs: number[] = [];
  ws.on('message', (data) => seqs.push((JSON.parse(String(data)) as BallMessage).seq));
  await new Promise((resolve, reject) => ws.once('open', resolve).once('error', reject));
  return { ws, seqs };
}
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const reaches = (fan: { seqs: number[] }, seq: number) => expect.poll(() => fan.seqs.at(-1), { timeout: 5000 }).toBe(seq);

describe('replay', () => {
  it('sends every missed ball in order, then live ones, while balls keep coming', async () => {
    const matchId = await newMatch(1050); // More than one database batch.
    const bowling = bowlLive(matchId, 60);
    const fans = [];
    for (const since of [0, 10, 500, 1049, 1050]) {
      fans.push({ since, ...(await connect(matchId, since)) });
      await sleep(10);
    }
    await bowling;
    for (const fan of fans) {
      await reaches(fan, 1110);
      expect(fan.seqs).toEqual(range(fan.since + 1, 1110));
      fan.ws.close();
    }
  }, 20_000); // Storing 1,110 balls takes a few seconds.

  it('a fan who drops and comes back with their last seq misses nothing', async () => {
    const matchId = await newMatch(3);
    const before = await connect(matchId, 0);
    await reaches(before, 3);
    before.ws.terminate();
    await bowlLive(matchId, 4);
    const after = await connect(matchId, before.seqs.at(-1));
    await bowlLive(matchId, 2);
    await reaches(after, 9);
    expect([...before.seqs, ...after.seqs]).toEqual(range(1, 9));
    after.ws.close();
  });

  it('without since, or with one from the future, sends live balls only', async () => {
    const matchId = await newMatch(5);
    const fans = [await connect(matchId), await connect(matchId, 999)];
    await bowlLive(matchId, 2);
    for (const fan of fans) {
      await reaches(fan, 7);
      expect(fan.seqs).toEqual([6, 7]);
      fan.ws.close();
    }
  });
});

describe('live balls', () => {
  it('reach fans on every server instance', async () => {
    const matchId = await newMatch(0);
    const fans = await Promise.all([connect(matchId, 0, one), connect(matchId, 0, two)]);
    await bowlLive(matchId, 3);
    for (const fan of fans) {
      await reaches(fan, 3);
      expect(fan.seqs).toEqual([1, 2, 3]);
      fan.ws.close();
    }
  });

  it('are filled in from the database when Redis loses one, and never sent twice', async () => {
    const matchId = await newMatch(0);
    const fan = await connect(matchId, 0);
    await bowlLive(matchId, 1);
    await reaches(fan, 1);
    await bowlNext(db, matchId); // Stored, but its Redis message is "lost".
    await bowlNext(db, matchId);
    const fourth = await bowlNext(db, matchId);
    await publish(fourth);
    await publish(fourth);
    await bowlLive(matchId, 1);
    await reaches(fan, 5);
    expect(fan.seqs).toEqual([1, 2, 3, 4, 5]);
    fan.ws.close();
  });
});

describe('other events', () => {
  it('playBall sends the leaderboard to fans after the last ball of an over', async () => {
    const matchId = await newMatch(0);
    const ws = new WebSocket(`${one.url}/ws?matchId=${matchId}&since=0`);
    const events: MatchEvent[] = [];
    ws.on('message', (data) => events.push(JSON.parse(String(data)) as MatchEvent));
    await new Promise((resolve) => ws.once('open', resolve));
    let ball = await playBall(db, redis, matchId);
    while (!ball.endsOver) ball = await playBall(db, redis, matchId);
    await expect.poll(() => events.at(-1)).toEqual({ type: 'leaderboard', matchId, leaderboard: [] });
    expect(events.filter((event) => event.type === 'ball')).toHaveLength(ball.seq);
    ws.close();
  });
});

describe('bad requests', () => {
  it.each([
    ['/ws', 400],
    ['/ws?matchId=nope&since=0', 404],
    ['/ws?matchId=nope&since=abc', 400],
    ['/ws?matchId=nope&since=-1', 400],
    ['/ws?matchId=a%00b', 400],
    ['/other?matchId=nope', 404],
  ])('%s is refused with %i', async (path, status) => {
    const ws = new WebSocket(one.url + path);
    const error = await new Promise<Error>((resolve) => ws.once('error', resolve));
    expect(error.message).toContain(String(status));
  });
});

describe('counting fans', () => {
  it('adds up both instances and goes back to 0', async () => {
    const matchId = await newMatch(1);
    const fans = [await connect(matchId, 0, one), await connect(matchId, 0, two)];
    await expect.poll(() => fansOnline(redis, matchId)).toBe(2);
    for (const { ws } of fans) ws.close();
    await expect.poll(() => fansOnline(redis, matchId)).toBe(0);
  });

  it('ignores an instance that stopped reporting', async () => {
    const matchId = `test-${randomUUID()}`;
    await redis.hset(`fans:${matchId}`, 'crashed', `5:${Date.now() - 60_000}`, 'alive', `2:${Date.now()}`);
    expect(await fansOnline(redis, matchId)).toBe(2);
    await redis.del(`fans:${matchId}`);
  });
});
