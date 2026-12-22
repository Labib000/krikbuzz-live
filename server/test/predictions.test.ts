import { randomUUID } from 'node:crypto';
import { type AuthResponse, type Avatar, type BallMessage, type Bucket, BUCKETS, type LeaderboardRow, type Prediction } from '@krikbuzz/shared';
import { and, eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createDb } from '../src/db/client.js';
import { matches, predictions } from '../src/db/schema.js';
import { createRedis } from '../src/lib/redis.js';
import { bucketFor, pointsFor } from '../src/predictions/scoring.js';
import { bowlNext, ensureMatch } from '../src/sim/bowlNext.js';
import { newInnings } from '../src/sim/engine.js';
import { TEST_DATABASE_URL, TEST_REDIS_URL } from './test-db.js';
import { noAi } from './fake-llm.js';

const { pool, db } = createDb(TEST_DATABASE_URL);
const redis = createRedis(TEST_REDIS_URL);
const app = createApp({ db, redis, llm: noAi, jwtSecret: 'x'.repeat(32) });

// The outcome weights add up to 101; these land inside each outcome's range (see engine.test.ts).
const at = (position: number) => () => position / 101;
const DOT = at(10);
const FOUR = at(80);
const WICKET = at(94);
const WIDE = at(98);

let matchId: string;
beforeEach(async () => {
  matchId = `test-${randomUUID()}`;
  await ensureMatch(db, matchId);
});
afterAll(async () => {
  await pool.query('TRUNCATE matches CASCADE');
  redis.disconnect();
  await pool.end();
});

async function newFan(name = 'Fan', avatar: Avatar | null = null) {
  const res = await request(app)
    .post('/api/auth/signup')
    .send({ email: `${randomUUID()}@example.com`, password: 'secret1', name, avatar });
  return (res.body as AuthResponse).token;
}
const predict = (token: string, body: object, id = matchId) =>
  request(app).post(`/api/matches/${id}/predictions`).set('Authorization', `Bearer ${token}`).send(body);
const guess = (over: number, bucket: Bucket = '0-5', innings = 1) => ({ innings, over, bucket });
async function mine(token: string) {
  const res = await request(app).get(`/api/matches/${matchId}/predictions/me`).set('Authorization', `Bearer ${token}`);
  return res.body.predictions as Prediction[];
}
async function leaderboard() {
  return (await request(app).get(`/api/matches/${matchId}/leaderboard`).expect(200)).body.leaderboard as LeaderboardRow[];
}
async function bowl(...outcomes: (() => number)[]) {
  let ball: BallMessage | undefined;
  for (const rng of outcomes) ball = await bowlNext(db, matchId, rng);
  return ball!;
}
const over = (rng: () => number) => Array.from({ length: 6 }, () => rng);

describe('scoring rules', () => {
  it('puts runs in the right bucket at every edge', () => {
    expect([0, 5, 6, 10, 11, 36].map(bucketFor)).toEqual(['0-5', '0-5', '6-10', '6-10', '11+', '11+']);
  });

  it('gives 10 for exact, 3 for the bucket next to it, 0 otherwise', () => {
    const table = BUCKETS.map((guessed) => BUCKETS.map((actual) => pointsFor(guessed, actual)));
    expect(table).toEqual([
      [10, 3, 0],
      [3, 10, 3],
      [0, 3, 10],
    ]);
  });
});

describe('POST /api/matches/:id/predictions', () => {
  it('saves a prediction for the next over', async () => {
    const res = await predict(await newFan(), guess(1, '6-10')).expect(201);
    expect(res.body.prediction).toEqual({ innings: 1, over: 1, bucket: '6-10', status: 'pending', points: null });
  });

  it('allows one per fan per over, even when sent twice at the same moment', async () => {
    const [fan, other] = await Promise.all([newFan(), newFan()]);
    const both = await Promise.all([predict(fan, guess(1)), predict(fan, guess(1, '11+'))]);
    expect(both.map((res) => res.status).sort()).toEqual([201, 409]);
    await predict(fan, guess(2)).expect(201);
    await predict(other, guess(1)).expect(201);
  });

  it('locks an over when it starts, even if its first ball is a wide', async () => {
    const fan = await newFan();
    await bowl(WIDE);
    await predict(fan, guess(1)).expect(409);
    await predict(fan, guess(2)).expect(201);
  });

  it('keeps the next over open until its first ball', async () => {
    const [fan, late] = await Promise.all([newFan(), newFan()]);
    await bowl(...over(DOT));
    await predict(fan, guess(1)).expect(409);
    await predict(fan, guess(2)).expect(201);
    await bowl(DOT);
    await predict(late, guess(2)).expect(409);
  });

  it('never accepts a prediction once ball 1 is stored, when both happen at the same moment', async () => {
    const fans = await Promise.all(Array.from({ length: 8 }, () => newFan()));
    const [ball, ...replies] = await Promise.all([bowl(DOT), ...fans.map((fan) => predict(fan, guess(1)))]);
    const saved = await db.select().from(predictions).where(eq(predictions.matchId, matchId));
    expect(saved).toHaveLength(replies.filter((res) => res.status === 201).length);
    for (const row of saved) expect(row.createdAt.getTime()).toBeLessThanOrEqual(Date.parse(ball.ts) + 5);
    await predict(fans[0]!, guess(1)).expect(409);
  });

  it('accepts the next innings, but not the ones after it or those already played', async () => {
    const fan = await newFan();
    await db.update(matches).set({ state: newInnings(3, null) }).where(eq(matches.id, matchId));
    await predict(fan, guess(1, '0-5', 4)).expect(201);
    await predict(fan, guess(1, '0-5', 5)).expect(400);
    await predict(fan, guess(20, '0-5', 2)).expect(409);
  });

  it('checks login, input and match', async () => {
    const fan = await newFan();
    await request(app).post(`/api/matches/${matchId}/predictions`).send(guess(1)).expect(401);
    for (const bad of [{}, guess(0), guess(21), guess(1.5), { ...guess(1), bucket: '7-9' }, { ...guess(1), innings: '1' }]) {
      await predict(fan, bad).expect(400);
    }
    await predict(fan, guess(1), 'nope').expect(404);
  });
});

describe('GET /api/matches/:id/predictions/votes', () => {
  const votes = (token: string, query = 'innings=1&over=1', id = matchId) =>
    request(app).get(`/api/matches/${id}/predictions/votes?${query}`).set('Authorization', `Bearer ${token}`);

  it('stays hidden until the fan has predicted that over, then counts everyone', async () => {
    const [a, b, c, watcher] = await Promise.all([newFan(), newFan(), newFan(), newFan()]);
    await predict(a, guess(1, '6-10')).expect(201);
    await predict(b, guess(1, '6-10')).expect(201);
    await predict(c, guess(1, '11+')).expect(201);
    // A vote on another over doesn't open this one, and isn't counted in it.
    await predict(watcher, guess(2, '0-5')).expect(201);
    await votes(watcher).expect(403);
    expect((await votes(a).expect(200)).body).toEqual({ votes: { '0-5': 0, '6-10': 2, '11+': 1 } });
  });

  it('can still be read once the over has started', async () => {
    const fan = await newFan();
    await predict(fan, guess(1)).expect(201);
    await bowl(DOT);
    expect((await votes(fan).expect(200)).body.votes['0-5']).toBe(1);
  });

  it('checks login, input and match', async () => {
    const fan = await newFan();
    await request(app).get(`/api/matches/${matchId}/predictions/votes?innings=1&over=1`).expect(401);
    for (const bad of ['', 'innings=1', 'innings=1&over=0', 'innings=1&over=21', 'innings=x&over=1']) await votes(fan, bad).expect(400);
    await votes(fan, 'innings=1&over=1', 'nope').expect(404);
  });
});

describe('after the over', () => {
  it('scores every prediction and orders the leaderboard', async () => {
    const [low, middle, high] = await Promise.all([newFan('Low'), newFan('Middle'), newFan('High', 'crown')]);
    await Promise.all([predict(low, guess(1, '0-5')), predict(middle, guess(1, '6-10')), predict(high, guess(1, '11+'))]);
    expect((await leaderboard()).map((row) => row.points)).toEqual([0, 0, 0]);

    // 3 fours and a wide: 13 runs. Extras count.
    const last = await bowl(FOUR, FOUR, FOUR, WIDE, DOT, DOT, DOT);
    expect(last.endsOver).toBe(true);
    expect((await leaderboard()).map((r) => [r.rank, r.name, r.avatar, r.points, r.exact])).toEqual([
      [1, 'High', 'crown', 10, 1],
      [2, 'Middle', null, 3, 0],
      [3, 'Low', null, 0, 0],
    ]);
    expect(await mine(low)).toEqual([{ ...guess(1, '0-5'), status: 'scored', points: 0 }]);
  });

  it('adds points over several overs and does not score an over early', async () => {
    const fan = await newFan();
    await predict(fan, guess(1, '0-5'));
    await predict(fan, guess(2, '6-10'));
    await bowl(...over(DOT), DOT, DOT);
    expect((await mine(fan)).map((p) => p.points)).toEqual([null, 10]);
    await bowl(DOT, DOT, DOT, DOT);
    expect((await leaderboard())[0]).toMatchObject({ points: 13, exact: 1 });
  });

  it('when an innings ends mid-over, scores that over and voids the ones never bowled', async () => {
    const fan = await newFan();
    // Nine down, three balls into over 5.
    const state = { ...newInnings(1, null), runs: 50, wickets: 9, legalBalls: 24, nextBatter: 11 };
    await db.update(matches).set({ state }).where(eq(matches.id, matchId));
    await predict(fan, guess(5));
    await predict(fan, guess(6));
    await predict(fan, guess(1, '0-5', 2));
    await bowl(DOT, DOT);
    const last = await bowl(WICKET);
    expect(last.endsOver).toBe(true);
    expect((await mine(fan)).map((p) => [p.innings, p.over, p.status, p.points])).toEqual([
      [2, 1, 'pending', null],
      [1, 6, 'void', null],
      [1, 5, 'scored', 10],
    ]);
    const pending = await db.select().from(predictions).where(and(eq(predictions.matchId, matchId), eq(predictions.innings, 1), eq(predictions.status, 'pending')));
    expect(pending).toEqual([]);
  });
});
