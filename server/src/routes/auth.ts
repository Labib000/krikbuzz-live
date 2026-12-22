import { type AuthResponse, AVATARS, type PublicUser } from '@krikbuzz/shared';
import { eq } from 'drizzle-orm';
import { Router } from 'express';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { LoginLimit } from '../auth/loginLimit.js';
import { hashPassword, verifyPassword } from '../auth/password.js';
import { signToken } from '../auth/tokens.js';
import type { Db } from '../db/client.js';
import { users } from '../db/schema.js';
import { parseBody } from '../lib/parseBody.js';
import { currentUser, requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';

const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address'));

// zod drops unknown fields, so sending { "role": "admin" } does nothing.
const signupSchema = z.object({
  email,
  password: z.string().min(6, 'Use at least 6 characters').max(128, 'Use at most 128 characters'),
  name: z.string().trim().min(1, 'Enter your name').max(50, 'Use at most 50 characters'),
  // May be left out or null.
  avatar: z.enum(AVATARS, 'Choose one of the pictures').nullish(),
});
const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password').max(128) });

export function createAuthRouter(db: Db, redis: Redis, jwtSecret: string) {
  const router = Router();
  const limit = new LoginLimit(redis);

  const reply = (user: typeof users.$inferSelect): AuthResponse => ({
    token: signToken(user.id, jwtSecret),
    // Fields are listed one by one so the password hash can never slip out.
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      avatar: user.avatar,
    } satisfies PublicUser,
  });

  router.post('/signup', async (req, res) => {
    const input = parseBody(signupSchema, req.body);
    const passwordHash = await hashPassword(input.password);
    // The unique email in the database decides, so two signups at the same moment can't both succeed.
    const [user] = await db
      .insert(users)
      .values({ email: input.email, name: input.name, passwordHash, avatar: input.avatar })
      .onConflictDoNothing()
      .returning();
    if (!user) throw new HttpError(409, 'This email already has an account');
    res.status(201).json(reply(user));
  });

  router.post('/login', async (req, res) => {
    const input = parseBody(loginSchema, req.body);
    const ip = req.ip ?? '';
    if (await limit.isBlocked(input.email, ip)) {
      throw new HttpError(429, 'Too many wrong passwords. Try again in 15 minutes');
    }

    const [user] = await db.select().from(users).where(eq(users.email, input.email));
    if (!(await verifyPassword(user?.passwordHash ?? null, input.password)) || !user) {
      await limit.recordFailure(input.email, ip);
      // The same message for both cases, so it doesn't reveal which emails exist.
      throw new HttpError(401, 'Wrong email or password');
    }
    await limit.clear(input.email, ip);
    res.json(reply(user));
  });

  /** Lets the page check a saved token after a reload. */
  router.get('/me', requireAuth(db, jwtSecret), (_req, res) => {
    res.json({ user: currentUser(res) });
  });

  return router;
}
