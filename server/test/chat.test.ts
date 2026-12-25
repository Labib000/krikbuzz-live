import { randomUUID } from 'node:crypto';
import { type AuthResponse, type Avatar, type ChatMessage, type MatchEvent, STICKERS } from '@krikbuzz/shared';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Llm } from '../src/ai/llm.js';
import { createApp } from '../src/app.js';
import { seedAdmin } from '../src/auth/seedAdmin.js';
import { CHAT_LIMIT, takeChatSlot } from '../src/chat/rateLimit.js';
import { isAbusive, isDoubtful } from '../src/chat/wordList.js';
import { createDb } from '../src/db/client.js';
import { chatMessages } from '../src/db/schema.js';
import { createRedis } from '../src/lib/redis.js';
import { ensureMatch } from '../src/sim/bowlNext.js';
import { matchChannel } from '../src/sim/publish.js';
import { fakeAi, noAi } from './fake-llm.js';
import { TEST_DATABASE_URL, TEST_REDIS_URL } from './test-db.js';

const { pool, db } = createDb(TEST_DATABASE_URL);
const redis = createRedis(TEST_REDIS_URL);
const subscriber = createRedis(TEST_REDIS_URL);
const events: MatchEvent[] = [];
const makeApp = (llm: Llm) => createApp({ db, redis, jwtSecret: 'x'.repeat(32), llm });
const app = makeApp(noAi);
const ADMIN = { email: `admin-${randomUUID()}@example.com`, password: 'admin-pass' };

let matchId: string;
beforeAll(async () => {
  await seedAdmin(db, ADMIN.email, ADMIN.password);
  subscriber.on('message', (_channel, text) => events.push(JSON.parse(text) as MatchEvent));
});
beforeEach(async () => {
  matchId = `test-${randomUUID()}`;
  await ensureMatch(db, matchId);
  events.length = 0;
  await subscriber.subscribe(matchChannel(matchId));
});
afterAll(async () => {
  await pool.query('TRUNCATE matches CASCADE');
  redis.disconnect();
  subscriber.disconnect();
  await pool.end();
});

async function newFan(name = 'Asha', avatar: Avatar | null = null) {
  const body = { email: `${randomUUID()}@example.com`, password: 'secret1', name, avatar };
  return (await request(app).post('/api/auth/signup').send(body)).body as AuthResponse;
}
const send = (token: string, text: unknown, on = app, id = matchId) =>
  request(on).post(`/api/matches/${id}/chat`).set('Authorization', `Bearer ${token}`).send({ text });
const history = async () => (await request(app).get(`/api/matches/${matchId}/chat`).expect(200)).body.messages as ChatMessage[];
/** Makes a text new, so there is no remembered verdict. A plain UUID can contain "bc", which is a swear word on our list. */
const unique = () => randomUUID().replace(/[^2689]/g, 'x');

describe('older messages', () => {
  it('come 50 at a time, without gaps or doubles, oldest first', async () => {
    const { user } = await newFan();
    const id = `test-${randomUUID()}`;
    await ensureMatch(db, id);
    await db.insert(chatMessages).values(Array.from({ length: 120 }, (_, n) => ({ matchId: id, userId: user.id, text: `m${n}` })));
    const get = async (query = '') => (await request(app).get(`/api/matches/${id}/chat${query}`).expect(200)).body.messages as ChatMessage[];
    const latest = await get();
    const middle = await get(`?before=${latest[0]!.id}`);
    const first = await get(`?before=${middle[0]!.id}`);
    expect([latest.length, middle.length, first.length]).toEqual([50, 50, 20]);
    expect([...first, ...middle, ...latest].map(({ text }) => text)).toEqual(Array.from({ length: 120 }, (_, n) => `m${n}`));
    expect(await get(`?before=${first[0]!.id}`)).toEqual([]);
  });

  it.each(['0', '-1', 'abc', '1.5', '99999999999'])('before=%s is a bad request', async (before) => {
    await request(app).get(`/api/matches/${matchId}/chat`).query({ before }).expect(400);
  });
});

describe('sending', () => {
  it('stores the message, returns it and sends it to everyone', async () => {
    const { token, user } = await newFan('Asha', 'lion');
    const res = await send(token, '  what a shot!  ').expect(201);
    const fan = { userId: user.id, name: 'Asha', avatar: 'lion' };
    const message = { type: 'chat', matchId, id: expect.any(Number), ...fan, text: 'what a shot!', ts: expect.any(String) };
    expect(res.body.message).toEqual(message);
    expect(await history()).toEqual([message]);
    await expect.poll(() => events).toEqual([message]);
  });

  it('checks login, input and match', async () => {
    const { token } = await newFan();
    await request(app).post(`/api/matches/${matchId}/chat`).send({ text: 'hi' }).expect(401);
    for (const bad of ['', '   ', 'x'.repeat(301), 5, undefined]) await send(token, bad).expect(400);
    await send(token, 'hi', app, 'nope').expect(404);
  });
});

describe('rate limit', () => {
  it('allows 5 messages per 10 s, then answers 429, for each fan separately', async () => {
    const [fan, other] = await Promise.all([newFan(), newFan()]);
    const replies = await Promise.all(Array.from({ length: 7 }, (_, i) => send(fan.token, `message ${i}`)));
    expect(replies.map((res) => res.status).sort()).toEqual([201, 201, 201, 201, 201, 429, 429]);
    const refused = await send(fan.token, 'again').expect(429);
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
    await send(other.token, 'hello').expect(201);
  });

  it('counts blocked messages too', async () => {
    const { token } = await newFan();
    for (let i = 0; i < CHAT_LIMIT; i++) await send(token, 'you bastard').expect(422);
    await send(token, 'hello').expect(429);
  });

  it('counts stickers too', async () => {
    const { token } = await newFan();
    for (let i = 0; i < CHAT_LIMIT; i++) await send(token, STICKERS[0]).expect(201);
    await send(token, STICKERS[0]).expect(429);
  });

  it('is a sliding window: slots come back one by one', async () => {
    const userId = -Math.floor(Math.random() * 1e9);
    const take = () => takeChatSlot(redis, userId, 300);
    expect(await take()).toBe(0);
    await new Promise((resolve) => setTimeout(resolve, 150));
    for (let i = 1; i < CHAT_LIMIT; i++) expect(await take()).toBe(0);
    expect(await take()).toBeGreaterThan(0);
    await new Promise((resolve) => setTimeout(resolve, 200));
    // Only the first one is old enough to have left the window.
    expect(await take()).toBe(0);
    expect(await take()).toBeGreaterThan(0);
  });
});

describe('moderation', () => {
  it('blocks with 422 what the AI rejects, and neither stores nor sends it', async () => {
    const { llm } = fakeAi((text) => ({ allowed: !text.includes('nasty') }));
    const { token } = await newFan();
    await send(token, `something nasty ${unique()}`, makeApp(llm)).expect(422);
    await send(token, `something nice ${unique()}`, makeApp(llm)).expect(201);
    expect(await history()).toHaveLength(1);
    await expect.poll(() => events).toHaveLength(1);
  });

  it('blocks clear abuse without asking the AI, and asks only once about the same text', async () => {
    const { llm, asked } = fakeAi(() => ({ allowed: true }));
    const { token } = await newFan();
    await send(token, 'fuck you', makeApp(llm)).expect(422);
    expect(asked).toEqual([]);
    const text = `great over ${unique()}`;
    await send(token, text, makeApp(llm)).expect(201);
    await send(token, text.toUpperCase(), makeApp(llm)).expect(201);
    expect(asked).toEqual([text]);
  });

  it('sends stickers without asking the AI, but still checks almost the same text', async () => {
    const { llm, asked } = fakeAi(() => ({ allowed: false }));
    const fans = await Promise.all([newFan(), newFan()]);
    // Two fans, because one may only send 5 messages in 10 s.
    for (const [i, sticker] of STICKERS.entries()) await send(fans[i % 2]!.token, sticker, makeApp(llm)).expect(201);
    expect(asked).toEqual([]);
    const almost = `${STICKERS[0]} ${unique()}`;
    await send(fans[0]!.token, almost, makeApp(llm)).expect(422);
    expect(asked).toEqual([almost]);
  });

  it('still works when every AI model is down', async () => {
    const { token } = await newFan();
    await send(token, 'you are a stupid idiot').expect(422);
    await send(token, 'that was a killer over').expect(201);
  });
});

describe('word list', () => {
  it.each(['fuck', 'FUUUCK off', 'f.u.c.k', 'f u c k you', 'b1tch', 'tu chutiya hai', 'BHENCHOD', 'चूतिया', '$hit'])('catches %s', (text) => {
    expect(isAbusive(text)).toBe(true);
  });

  it.each(['that was a killer over', 'classic cover drive', 'Scunthorpe', 'he bowled a dickens of a ball', 'need 5 off 3', 'a b c', 'kya shot maara yaar', '4 4 6 what an over!', 'India 154/3'])('leaves %s alone', (text) => {
    expect(isAbusive(text)).toBe(false);
    expect(isDoubtful(text)).toBe(false);
  });
});

describe('deleting', () => {
  it('is for admins only and removes the message for everyone', async () => {
    const { token } = await newFan();
    const { id } = (await send(token, 'delete me')).body.message as ChatMessage;
    const admin = (await request(app).post('/api/auth/login').send(ADMIN)).body as AuthResponse;
    const remove = (bearer: string, messageId: unknown = id) =>
      request(app).delete(`/api/matches/${matchId}/chat/${messageId}`).set('Authorization', `Bearer ${bearer}`);
    await remove(token).expect(403);
    await remove(admin.token).expect(200);
    await remove(admin.token).expect(404);
    await remove(admin.token, 'abc').expect(404);
    expect(await history()).toEqual([]);
    await expect.poll(() => events.at(-1)).toEqual({ type: 'chat-deleted', matchId, id });
  });
});
