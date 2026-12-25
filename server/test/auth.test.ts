import { randomUUID } from 'node:crypto';
import { DEMO_FAN } from '@krikbuzz/shared';
import type { AuthResponse, BallMessage } from '@krikbuzz/shared';
import { eq } from 'drizzle-orm';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { seedAdmin } from '../src/auth/seedAdmin.js';
import { seedDemoFan } from '../src/auth/seedDemoFan.js';
import { createDb } from '../src/db/client.js';
import { matches, balls as ballsTable, users } from '../src/db/schema.js';
import { createRedis } from '../src/lib/redis.js';
import { bowlNext, ensureMatch } from '../src/sim/bowlNext.js';
import { TEST_DATABASE_URL, TEST_REDIS_URL } from './test-db.js';
import { noAi } from './fake-llm.js';

const { pool, db } = createDb(TEST_DATABASE_URL);
const redis = createRedis(TEST_REDIS_URL);
const jwtSecret = 'test-secret-that-is-32-characters!';
const app = createApp({ db, redis, llm: noAi, jwtSecret });
const matchId = `test-${randomUUID()}`;
const ADMIN = { email: `admin-${randomUUID()}@example.com`, password: 'admin-pass' };

const newFan = () => ({ email: `${randomUUID()}@example.com`, password: 'secret1', name: 'Asha' });
const signup = (body: object) => request(app).post('/api/auth/signup').send(body);
const login = (body: object) => request(app).post('/api/auth/login').send(body);
const tokenOf = async (req: request.Test) => ((await req).body as AuthResponse).token;

beforeAll(async () => {
  await ensureMatch(db, matchId);
  await seedAdmin(db, ADMIN.email, ADMIN.password);
});
afterAll(async () => {
  await db.delete(ballsTable).where(eq(ballsTable.matchId, matchId));
  await db.delete(matches).where(eq(matches.id, matchId));
  redis.disconnect();
  await pool.end();
});

describe('signup', () => {
  it('returns a token and the user, without the password', async () => {
    const fan = newFan();
    const res = await signup(fan).expect(201);
    expect(res.body).toEqual({
      token: expect.any(String),
      user: { id: expect.any(Number), email: fan.email, name: 'Asha', role: 'fan', avatar: null },
    });
  });

  it('never makes an admin', async () => {
    const res = await signup({ ...newFan(), role: 'admin' }).expect(201);
    expect(res.body.user.role).toBe('fan');
  });

  it('remembers the chosen avatar, which is optional', async () => {
    const res = await signup({ ...newFan(), avatar: 'lion' }).expect(201);
    expect(res.body.user.avatar).toBe('lion');
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${res.body.token}`).expect(200);
    expect(me.body.user).toEqual(res.body.user);
    await signup({ ...newFan(), avatar: null }).expect(201);
  });

  it('allows an email only once, ignoring upper case, even at the same moment', async () => {
    const fan = newFan();
    const both = await Promise.all([signup(fan), signup({ ...fan, email: fan.email.toUpperCase() })]);
    expect(both.map((res) => res.status).sort()).toEqual([201, 409]);
  });

  it.each([
    ['no body', {}],
    ['a bad email', { ...newFan(), email: 'nope' }],
    ['a short password', { ...newFan(), password: '12345' }],
    ['an unknown avatar', { ...newFan(), avatar: 'dragon' }],
    ['the avatar of the admin', { ...newFan(), avatar: 'admin' }],
    ['a blank name', { ...newFan(), name: '  ' }],
    ['a number as password', { ...newFan(), password: 123456 }],
  ])('answers 400 for %s', async (_name, body) => {
    const res = await signup(body).expect(400);
    expect(res.body).toEqual({ error: expect.any(String) });
  });
});

describe('login', () => {
  it('works with the right password only, and hides which emails exist', async () => {
    const fan = newFan();
    await signup(fan);
    const res = await login({ email: fan.email.toUpperCase(), password: fan.password }).expect(200);
    expect(res.body.user.email).toBe(fan.email);
    const wrong = await login({ ...fan, password: 'wrong-one' }).expect(401);
    const unknown = await login({ email: newFan().email, password: 'wrong-one' }).expect(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('blocks guessing after 10 wrong passwords, for that email only', async () => {
    const [fan, other] = [newFan(), newFan()];
    await Promise.all([signup(fan), signup(other)]);
    for (let i = 0; i < 10; i++) await login({ ...fan, password: 'wrong-one' }).expect(401);
    await login(fan).expect(429);
    await login(other).expect(200);
  });
});

describe('tokens', () => {
  const me = (header?: string) => {
    const req = request(app).get('/api/auth/me');
    return header === undefined ? req : req.set('Authorization', header);
  };

  it('identify the user', async () => {
    const fan = newFan();
    const res = await me(`Bearer ${await tokenOf(signup(fan))}`).expect(200);
    expect(res.body.user.email).toBe(fan.email);
  });

  it.each([
    ['missing', undefined],
    ['nonsense', 'Bearer abc'],
    ['signed with another secret', `Bearer ${jwt.sign({}, 'y'.repeat(32), { subject: '1' })}`],
    ['unsigned', `Bearer ${jwt.sign({}, '', { algorithm: 'none', subject: '1' })}`],
    ['expired', `Bearer ${jwt.sign({}, jwtSecret, { subject: '1', expiresIn: -1 })}`],
    ['for a user who is gone', `Bearer ${jwt.sign({}, jwtSecret, { subject: '999999' })}`],
  ])('are refused when %s', async (_name, header) => {
    await me(header).expect(401);
  });
});

describe('POST /api/matches/:id/simulate', () => {
  const simulate = (token?: string, body: object = {}, id = matchId) => {
    const req = request(app).post(`/api/matches/${id}/simulate`).send(body);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  it('is for admins only', async () => {
    await simulate().expect(401);
    await simulate(await tokenOf(signup(newFan()))).expect(403);
    const res = await simulate(await tokenOf(login(ADMIN))).expect(200);
    expect(res.body.balls).toHaveLength(1);
  });

  it('checks its input', async () => {
    const token = await tokenOf(login(ADMIN));
    await simulate(token, { balls: 0 }).expect(400);
    await simulate(token, { balls: 7 }).expect(400);
    await simulate(token, {}, 'nope').expect(404);
  });

  it('leaves no gap in seq while the simulator bowls at the same moment', async () => {
    const token = await tokenOf(login(ADMIN));
    await Promise.all([simulate(token, { balls: 6 }), simulate(token, { balls: 6 }), ...Array.from({ length: 5 }, () => bowlNext(db, matchId))]);
    const res = await request(app).get(`/api/matches/${matchId}/balls`).expect(200);
    const seqs = (res.body.balls as BallMessage[]).map((ball) => ball.seq);
    expect(seqs).toEqual(Array.from({ length: 18 }, (_, i) => i + 1));
  });
});

describe('seedAdmin', () => {
  it('moves the admin role when the env email changes', async () => {
    const next = { email: `new-${randomUUID()}@example.com`, password: 'next-pass' };
    await seedAdmin(db, next.email, next.password);
    const admins = await db.select({ email: users.email, avatar: users.avatar }).from(users).where(eq(users.role, 'admin'));
    expect(admins).toEqual([{ email: next.email, avatar: 'admin' }]);
    // The old admin is a fan again and loses the admin's avatar too.
    const [old] = await db.select({ role: users.role, avatar: users.avatar }).from(users).where(eq(users.email, ADMIN.email));
    expect(old).toEqual({ role: 'fan', avatar: null });
    await login(next).expect(200);
  });
});

describe('seedDemoFan', () => {
  const demo = { email: DEMO_FAN.email, password: DEMO_FAN.password };
  const isDemo = eq(users.email, DEMO_FAN.email);

  it('creates a normal fan that anyone can log in with', async () => {
    await seedDemoFan(db);
    const res = await login(demo).expect(200);
    expect(res.body.user).toMatchObject({ name: 'Demo Fan', role: 'fan', avatar: 'bat' });
  });

  it('repairs the account at the next start and never makes a second one', async () => {
    await db.update(users).set({ name: 'Rude name', avatar: null, passwordHash: 'x', chatBannedAt: new Date() }).where(isDemo);
    await seedDemoFan(db);
    const rows = await db.select().from(users).where(isDemo);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: 'Demo Fan', avatar: 'bat', chatBannedAt: null });
    await login(demo).expect(200);
  });

  it('never gives its public password to an admin with the same email', async () => {
    await seedAdmin(db, DEMO_FAN.email, 'private-admin-pass');
    await seedDemoFan(db);
    await login(demo).expect(401);
    const [admin] = await db.select({ role: users.role, name: users.name }).from(users).where(isDemo);
    expect(admin?.role).toBe('admin');
    await seedAdmin(db, ADMIN.email, ADMIN.password);
  });
});
