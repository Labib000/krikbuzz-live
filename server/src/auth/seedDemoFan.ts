import { DEMO_FAN } from '@krikbuzz/shared';
import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { users } from '../db/schema.js';
import { hashPassword } from './password.js';

/**
 * Creates the public demo account, a normal fan. Its login is no secret, so this runs at every
 * start and also repairs it: the name, the picture and the password are reset, and a chat ban is lifted.
 */
export async function seedDemoFan(db: Db) {
  const { email, password, name, avatar } = DEMO_FAN;
  const passwordHash = await hashPassword(password);
  await db
    .insert(users)
    .values({ email, name, avatar, passwordHash })
    .onConflictDoUpdate({
      target: users.email,
      set: { name, avatar, passwordHash, chatBannedAt: null },
      // If ADMIN_EMAIL is ever set to this address, the admin must not get a public password.
      setWhere: eq(users.role, 'fan'),
    });
}
