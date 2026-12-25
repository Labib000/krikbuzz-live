import { randomUUID } from 'node:crypto';
import type { AdminCharts, AdminStatus, AdminUserDetail, AdminUserPage, AuthResponse } from '@krikbuzz/shared';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PAGE_SIZE } from '../src/admin/users.js';
import { DAILY_CALLS, usageKey } from '../src/ai/budget.js';
import { MODELS } from '../src/ai/llm.js';
import { createApp } from '../src/app.js';
import { seedAdmin } from '../src/auth/seedAdmin.js';
import { createDb } from '../src/db/client.js';
import { readCharts } from '../src/admin/charts.js';
import { balls, chatMessages, predictions, users } from '../src/db/schema.js';
import { createRedis } from '../src/lib/redis.js';
import { ensureMatch } from '../src/sim/bowlNext.js';
import { fansHistory, rememberFans, reportFans } from '../src/ws/fans.js';
import { noAi } from './fake-llm.js';
import { TEST_DATABASE_URL, TEST_REDIS_URL } from './test-db.js';

const { pool, db } = createDb(TEST_DATABASE_URL);
const redis = createRedis(TEST_REDIS_URL);
const app = createApp({ db, redis, jwtSecret: 'x'.repeat(32), llm: noAi });
const ADMIN = { email: `admin-${randomUUID()}@example.com`, password: 'admin-pass' };
const matchId = `test-${randomUUID()}`;

let admin: AuthResponse;
beforeAll(async () => {
  await seedAdmin(db, ADMIN.email, ADMIN.password);
  await ensureMatch(db, matchId);
  admin = (await request(app).post('/api/auth/login').send(ADMIN).expect(200)).body as AuthResponse;
});
afterAll(async () => {
  await pool.query('TRUNCATE matches CASCADE');
  redis.disconnect();
  await pool.end();
});

/** Every test uses its own tag, because the test database also has users of other tests. */
const newTag = () => randomUUID().slice(0, 8);
async function newFan(name = 'Asha', email = `${randomUUID()}@example.com`) {
  const res = await request(app).post('/api/auth/signup').send({ email, password: 'secret1', name, avatar: 'lion' }).expect(201);
  return res.body as AuthResponse;
}
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const list = async (query: Record<string, unknown>) =>
  (await request(app).get('/api/admin/users').query(query).set(bearer(admin.token)).expect(200)).body as AdminUserPage;
const get = (id: unknown) => request(app).get(`/api/admin/users/${id}`).set(bearer(admin.token));
const change = (id: unknown, body: object) => request(app).patch(`/api/admin/users/${id}`).set(bearer(admin.token)).send(body);
const chat = (token: string) => request(app).post(`/api/matches/${matchId}/chat`).set(bearer(token)).send({ text: 'well played' });

describe('only admins', () => {
  it.each([
    ['get', '/api/admin/status'],
    ['get', '/api/admin/charts'],
    ['get', '/api/admin/users'],
    ['get', '/api/admin/users/1'],
    ['patch', '/api/admin/users/1'],
    ['get', '/api/admin/nope'],
  ] as const)('%s %s: 401 without a login, 403 for a fan', async (method, path) => {
    const fan = await newFan();
    await request(app)[method](path).expect(401);
    await request(app)[method](path).set(bearer(fan.token)).expect(403);
  });
});

describe('the users list', () => {
  it('shows what an admin needs, and never the password', async () => {
    const tag = newTag();
    const { user } = await newFan(`Asha ${tag}`);
    const page = await list({ search: tag });
    expect(page).toEqual({
      users: [{ ...user, joinedAt: expect.any(String), chatBannedAt: null, predictions: 0 }],
      total: 1,
      page: 1,
      pageSize: PAGE_SIZE,
    });
    const detail = await get(user.id).expect(200);
    expect(JSON.stringify([page, detail.body])).not.toMatch(/argon2|password/i);
  });

  it('finds names and emails, in any case, and takes % and _ literally', async () => {
    const tag = newTag();
    await newFan(`Zoya ${tag}`);
    await newFan('Ravi', `ravi.${tag}@example.com`);
    await newFan(`100%_${tag}`);
    expect((await list({ search: `  ${tag.toUpperCase()} ` })).total).toBe(3);
    expect((await list({ search: `100%_${tag}` })).total).toBe(1);
    expect((await list({ search: `%${tag}` })).total).toBe(0);
    expect((await list({ search: `100__${tag}` })).total).toBe(0);
    expect((await list({ search: `\\${tag}` })).total).toBe(0);
  });

  it('gives 20 users a page, newest first, each exactly once', async () => {
    const tag = newTag();
    const rows = Array.from({ length: PAGE_SIZE + 3 }, (_, i) => ({ email: `${tag}-${i}@example.com`, name: tag, passwordHash: 'x' }));
    await db.insert(users).values(rows);
    const [first, second, third] = await Promise.all([1, 2, 3].map((page) => list({ search: tag, page })));
    expect([first, second, third].map((page) => page!.users.length)).toEqual([PAGE_SIZE, 3, 0]);
    expect(third!.total).toBe(PAGE_SIZE + 3);
    const ids = [...first!.users, ...second!.users].map((user) => user.id);
    expect(ids).toEqual([...new Set(ids)].sort((a, b) => b - a));
  });

  it('filters fans and banned users', async () => {
    const tag = newTag();
    const [banned] = await Promise.all([newFan(`A ${tag}`), newFan(`B ${tag}`)]);
    await change(banned.user.id, { chatBanned: true }).expect(200);
    expect((await list({ search: tag, filter: 'banned' })).users.map((user) => user.id)).toEqual([banned.user.id]);
    expect((await list({ search: tag, filter: 'fans' })).total).toBe(2);
    expect((await list({ search: ADMIN.email })).total).toBe(1);
    expect((await list({ search: ADMIN.email, filter: 'fans' })).total).toBe(0);
  });

  it.each([{ page: 0 }, { page: 'x' }, { filter: 'admins' }, { search: 'x'.repeat(101) }, { search: 'a\0b' }, { search: ['a', 'b'] }])(
    'refuses %j',
    async (query) => {
      await request(app).get('/api/admin/users').query(query).set(bearer(admin.token)).expect(400);
    },
  );
});

describe('one user', () => {
  it('has their points and their 5 latest messages, newest first', async () => {
    const { token, user } = await newFan();
    const prediction = { userId: user.id, matchId, innings: 1, bucket: '0-5' as const, status: 'scored' as const };
    await db.insert(predictions).values([
      { ...prediction, over: 1, points: 10 },
      { ...prediction, over: 2, points: 3 },
      { ...prediction, over: 3, status: 'pending' },
    ]);
    // Straight into the database, because the chat allows only 5 messages in 10 s.
    await pool.query("INSERT INTO chat_messages (match_id, user_id, text) SELECT $1, $2, 'message ' || n FROM generate_series(1, 6) n", [
      matchId,
      user.id,
    ]);
    await chat(token).expect(201);
    const detail = (await get(user.id).expect(200)).body.user as AdminUserDetail;
    expect(detail).toMatchObject({ ...user, predictions: 3, points: 13, exact: 1, close: 1, missed: 0, messages: 7 });
    expect(detail.latestMessages.map((message) => message.text)).toEqual(['well played', 'message 6', 'message 5', 'message 4', 'message 3']);
  });

  it.each([0, -1, 'abc', 2_147_483_647, 99_999_999_999])('answers 404 for the id %s', async (id) => {
    await get(id).expect(404);
    await change(id, { name: 'X' }).expect(404);
  });
});

describe('changing a user', () => {
  it('changes only the fields that were sent', async () => {
    const { user } = await newFan('Bad name');
    const renamed = (await change(user.id, { name: '  Good name ' }).expect(200)).body.user;
    expect(renamed).toMatchObject({ name: 'Good name', avatar: 'lion', chatBannedAt: null });
    const noPicture = (await change(user.id, { avatar: null }).expect(200)).body.user;
    expect(noPicture).toMatchObject({ name: 'Good name', avatar: null });
  });

  it('ignores the role, the email and the password', async () => {
    const { user } = await newFan();
    const [before] = await db.select().from(users).where(eq(users.id, user.id));
    await change(user.id, { name: 'New', role: 'admin', email: 'x@example.com', passwordHash: 'x' }).expect(200);
    await change(user.id, { role: 'admin' }).expect(400); // Nothing left to change.
    const [after] = await db.select().from(users).where(eq(users.id, user.id));
    expect(after).toEqual({ ...before, name: 'New' });
  });

  it.each([{}, { name: ' ' }, { name: 'x'.repeat(51) }, { avatar: 'admin' }, { avatar: 'dog' }, { chatBanned: 'yes' }])(
    'refuses %j',
    async (body) => {
      const { user } = await newFan();
      await change(user.id, body).expect(400);
    },
  );

  it('never touches the admin account', async () => {
    for (const body of [{ chatBanned: true }, { name: 'X' }, { avatar: 'lion' }]) await change(admin.user.id, body).expect(403);
    expect((await get(admin.user.id)).body.user).toMatchObject({ ...admin.user, chatBannedAt: null });
  });
});

describe('chat ban', () => {
  it('stops the next message, not the login or the rest, until it is lifted', async () => {
    const { token, user } = await newFan();
    await chat(token).expect(201);

    const first = (await change(user.id, { chatBanned: true }).expect(200)).body.user as AdminUserDetail;
    expect(first.chatBannedAt).toEqual(expect.any(String));
    // More than 5: a ban comes before the rate limit, so it stays a 403.
    for (let i = 0; i < 6; i++) expect((await chat(token)).body).toEqual({ error: 'You can’t post in the chat' });
    await chat(token).expect(403);
    const again = (await change(user.id, { chatBanned: true }).expect(200)).body.user as AdminUserDetail;
    expect(again.chatBannedAt).toBe(first.chatBannedAt);

    await request(app).get('/api/auth/me').set(bearer(token)).expect(200, { user });
    await request(app).get(`/api/matches/${matchId}/chat`).expect(200);
    await request(app).post(`/api/matches/${matchId}/predictions`).set(bearer(token)).send({ innings: 1, over: 5, bucket: '0-5' }).expect(201);

    await change(user.id, { chatBanned: false }).expect(200);
    await chat(token).expect(201);
  });
});

describe('the overview', () => {
  const read = async () => (await request(app).get('/api/admin/status').set(bearer(admin.token)).expect(200)).body as AdminStatus;

  it('counts users, bans, predictions, messages and fans', async () => {
    const before = await read();
    const { token, user } = await newFan();
    await chat(token).expect(201);
    await request(app).post(`/api/matches/${matchId}/predictions`).set(bearer(token)).send({ innings: 1, over: 6, bucket: '0-5' }).expect(201);
    await change(user.id, { chatBanned: true }).expect(200);
    // Two servers with their own fans.
    await reportFans(redis, 'demo', 'server-a', 3);
    await reportFans(redis, 'demo', 'server-b', 4);
    expect(await read()).toEqual({
      ...before,
      fansOnline: 7,
      users: before.users + 1,
      banned: before.banned + 1,
      predictions: before.predictions + 1,
      messages: before.messages + 1,
    });
    await redis.del('fans:demo');
  });

  it('adds up the AI calls of both models, against the limit this server uses', async () => {
    const keys = [MODELS.geminiLite, MODELS.geminiLiteOlder].map((model) => usageKey('ask', model.id));
    await redis.mset(keys[0]!, 5, keys[1]!, 7);
    expect((await read()).ai.find(({ feature }) => feature === 'ask')).toEqual({ feature: 'ask', used: 12, limit: 2 * DAILY_CALLS.ask });
    await redis.mset(keys[0]!, DAILY_CALLS.ask + 3, keys[1]!, 7);
    expect((await read()).ai.find(({ feature }) => feature === 'ask')?.used).toBe(DAILY_CALLS.ask + 7);
    await redis.del(keys);
    const small = createApp({ db, redis, jwtSecret: 'x'.repeat(32), llm: noAi, dailyCalls: { commentary: 20, ask: 10, summary: 5 } });
    const res = await request(small).get('/api/admin/status').set(bearer(admin.token)).expect(200);
    expect((res.body as AdminStatus).ai.map(({ feature, limit }) => [feature, limit])).toEqual([['commentary', 40], ['ask', 20], ['summary', 10]]);
  });
});

describe('the graphs', () => {
  const INDIA = 330;
  // 25 Dec 2026, 20:10 in India.
  const NOW = Date.parse('2026-12-25T14:40:00Z');
  const ask = (query: object) => request(app).get('/api/admin/charts').query(query).set(bearer(admin.token));

  it('counts by hour and by day on the clock of the admin', async () => {
    const { user } = await newFan();
    const times = {
      '19:59 in India': '2026-12-25T14:29:00Z',
      '20:01 in India': '2026-12-25T14:31:00Z',
      'just before midnight in India': '2026-12-24T18:29:59Z',
      'midnight in India': '2026-12-24T18:30:00Z',
      'too old for both': '2026-12-18T18:29:59Z',
    };
    const before = { day: await readCharts(db, redis, '24h', INDIA, NOW), week: await readCharts(db, redis, '7d', INDIA, NOW) };
    await db.insert(chatMessages).values(Object.entries(times).map(([text, time]) => ({ matchId, userId: user.id, text, createdAt: new Date(time) })));
    const added = async (range: '24h' | '7d', old: AdminCharts) =>
      (await readCharts(db, redis, range, INDIA, NOW)).activity
        .map(({ at, messages }, i) => ({ at, messages: messages - old.activity[i]!.messages }))
        .filter(({ messages }) => messages > 0);

    expect(before.day.activity).toHaveLength(24);
    expect(before.week.activity).toHaveLength(7);
    expect(await added('24h', before.day)).toEqual([
      { at: '2026-12-24T23:00', messages: 1 },
      { at: '2026-12-25T00:00', messages: 1 },
      { at: '2026-12-25T19:00', messages: 1 },
      { at: '2026-12-25T20:00', messages: 1 },
    ]);
    expect(await added('7d', before.week)).toEqual([
      { at: '2026-12-24T00:00', messages: 1 },
      { at: '2026-12-25T00:00', messages: 3 },
    ]);
  });

  it('answers over HTTP, and what an admin just did is in the last step', async () => {
    const before = (await ask({ range: '7d', offset: INDIA }).expect(200)).body as AdminCharts;
    const { token } = await newFan();
    await chat(token).expect(201);
    await request(app).post(`/api/matches/${matchId}/predictions`).set(bearer(token)).send({ innings: 1, over: 7, bucket: '11+' }).expect(201);
    const after = (await ask({ range: '7d', offset: INDIA }).expect(200)).body as AdminCharts;
    const last = before.activity.at(-1)!;
    expect(after.activity.at(-1)).toEqual({ at: last.at, users: last.users + 1, messages: last.messages + 1, predictions: last.predictions + 1 });
    expect(after.picks.map(({ bucket }) => bucket)).toEqual(['0-5', '6-10', '11+']);
    expect(after.picks[2]!.picks).toBe(before.picks[2]!.picks + 1);
  });

  it.each([{ range: '30d' }, { offset: 'x' }, { offset: 900 }, { offset: 1.5 }])('refuses %o', async (query) => {
    await ask(query).expect(400);
  });

  it('adds up the overs of the innings being played', async () => {
    await ensureMatch(db, 'demo');
    const ball = (seq: number, innings: number, over: number, runs: number, isOut = false) => ({
      matchId: 'demo', seq, innings, over, legalBall: 1, batter: 'A', nonStriker: 'B', bowler: 'C', runs, batRuns: runs, extras: 0, isLegal: true,
      wicket: isOut ? { kind: 'bowled' as const, player: 'A' } : null,
      scoreRuns: 0, scoreWickets: 0, scoreLegalBalls: 0, commentary: '', commentarySource: 'template' as const,
    });
    expect((await readCharts(db, redis, '24h', 0)).overs).toEqual([]);
    await db.insert(balls).values([ball(1, 1, 1, 6), ball(2, 2, 1, 4), ball(3, 2, 1, 0, true), ball(4, 2, 2, 1)]);
    expect((await readCharts(db, redis, '24h', 0)).overs).toEqual([
      { over: 1, runs: 4, wickets: 1 },
      { over: 2, runs: 1, wickets: 0 },
    ]);
    await db.delete(balls).where(eq(balls.matchId, 'demo'));
  });

  it('remembers the fans once a minute, with every server together', async () => {
    const id = `test-${randomUUID()}`;
    const minute = 60_000;
    expect(await fansHistory(redis, id, NOW)).toEqual([]);
    await reportFans(redis, id, 'server-a', 3);
    await reportFans(redis, id, 'server-b', 4);
    await rememberFans(redis, id, NOW - 32 * minute);
    await reportFans(redis, id, 'server-b', 1);
    // The same minute again: ignored.
    await rememberFans(redis, id, NOW - 32 * minute);
    // Nothing for half an hour, so nobody was watching then.
    await rememberFans(redis, id, NOW);
    expect(await fansHistory(redis, id, NOW)).toEqual([
      { at: '2026-12-25T14:00:00.000Z', fans: 7 },
      { at: '2026-12-25T14:15:00.000Z', fans: 0 },
      { at: '2026-12-25T14:30:00.000Z', fans: 4 },
    ]);
    // A day later the old counts are gone.
    await rememberFans(redis, id, NOW + 24 * 60 * minute);
    expect(await redis.zcard(`fans-history:${id}`)).toBe(1);
    await redis.del(`fans-history:${id}`);
  });
});
