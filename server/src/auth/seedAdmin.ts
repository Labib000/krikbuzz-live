import { and, eq, ne } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { users } from '../db/schema.js';
import { hashPassword } from './password.js';

/**
 * Makes the account in ADMIN_EMAIL the only admin. This runs at every start, so
 * changing the env variables changes the admin. There is no other way to become one.
 */
export async function seedAdmin(db: Db, adminEmail: string, password: string) {
  const email = adminEmail.toLowerCase();
  const passwordHash = await hashPassword(password);
  await db.transaction(async (tx) => {
    await tx.update(users).set({ role: 'fan' }).where(and(eq(users.role, 'admin'), ne(users.email, email)));
    await tx
      .insert(users)
      .values({ email, name: 'Admin', passwordHash, role: 'admin' })
      .onConflictDoUpdate({ target: users.email, set: { passwordHash, role: 'admin' } });
  });
}
