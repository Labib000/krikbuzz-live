import { Router } from 'express';
import type { Redis } from 'ioredis';
import { z } from 'zod';
import { readCharts } from '../admin/charts.js';
import { readStatus } from '../admin/status.js';
import { changeUser, getUser, listUsers } from '../admin/users.js';
import type { DailyCalls } from '../ai/budget.js';
import { avatarSchema, nameSchema } from '../auth/fields.js';
import type { Db } from '../db/client.js';
import { parseBody } from '../lib/parseBody.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';

const listSchema = z.object({
  search: z.string().trim().max(100, 'Use at most 100 characters').default(''),
  filter: z.enum(['all', 'fans', 'banned']).default('all'),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
});
const chartsSchema = z.object({
  range: z.enum(['24h', '7d']).default('24h'),
  // Minutes ahead of UTC. The real ones go from -12 to +14 hours.
  offset: z.coerce.number().int().min(-720).max(840).default(0),
});
const changesSchema = z
  .object({ name: nameSchema, avatar: avatarSchema.nullable(), chatBanned: z.boolean() })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, 'Nothing to change');
const idSchema = z.coerce.number().int().min(1).max(2_147_483_647);

function parseId(text: unknown) {
  const id = idSchema.safeParse(text);
  if (!id.success) throw new HttpError(404, 'User not found');
  return id.data;
}

/** Everything under /api/admin. Both checks come first, so no route here can forget them. */
export function createAdminRouter(db: Db, redis: Redis, jwtSecret: string, dailyCalls: DailyCalls) {
  const router = Router();
  router.use(requireAuth(db, jwtSecret), requireAdmin);

  router.get('/status', async (_req, res) => {
    res.json(await readStatus(db, redis, dailyCalls));
  });

  router.get('/charts', async (req, res) => {
    const { range, offset } = parseBody(chartsSchema, req.query);
    res.json(await readCharts(db, redis, range, offset));
  });

  router.get('/users', async (req, res) => {
    res.json(await listUsers(db, parseBody(listSchema, req.query)));
  });

  router.get('/users/:id', async (req, res) => {
    res.json({ user: await getUser(db, parseId(req.params.id)) });
  });

  router.patch('/users/:id', async (req, res) => {
    const id = parseId(req.params.id);
    res.json({ user: await changeUser(db, id, parseBody(changesSchema, req.body)) });
  });

  return router;
}
