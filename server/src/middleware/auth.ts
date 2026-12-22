import type { PublicUser } from '@krikbuzz/shared';
import { eq } from 'drizzle-orm';
import type { RequestHandler, Response } from 'express';
import { verifyToken } from '../auth/tokens.js';
import type { Db } from '../db/client.js';
import { users } from '../db/schema.js';
import { HttpError } from './errors.js';

/**
 * Requires `Authorization: Bearer <token>`. The user is loaded from the database
 * each time, so a role change or deleted account counts from the next request.
 */
export function requireAuth(db: Db, jwtSecret: string): RequestHandler {
  return async (req, res, next) => {
    const [scheme, token] = (req.get('authorization') ?? '').split(' ');
    const userId = scheme?.toLowerCase() === 'bearer' && token ? verifyToken(token, jwtSecret) : null;
    if (userId === null) throw new HttpError(401, 'Please log in');

    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        avatar: users.avatar,
      })
      .from(users)
      .where(eq(users.id, userId));
    if (!user) throw new HttpError(401, 'Please log in');
    res.locals.user = user;
    next();
  };
}

/** Use after requireAuth. */
export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (currentUser(res).role !== 'admin') throw new HttpError(403, 'Admins only');
  next();
};

/** The logged-in user. Only for routes that use requireAuth. */
export function currentUser(res: Response): PublicUser {
  return res.locals.user as PublicUser;
}
