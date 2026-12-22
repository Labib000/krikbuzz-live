import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type pg from 'pg';

// server/drizzle, from either src/db/ or dist/db/.
const MIGRATIONS_DIR = fileURLToPath(new URL('../../drizzle', import.meta.url));

// Any fixed number works, as long as every instance uses the same one.
const MIGRATION_LOCK_ID = 727_001;

/**
 * Applies pending migrations at startup. If two instances start together, the
 * advisory lock makes the second wait; it then finds nothing left to do.
 */
export async function runMigrations(pool: pg.Pool) {
  // The lock belongs to one connection, so lock, migrate and unlock must share it.
  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_ID]);
    try {
      await migrate(drizzle(client), { migrationsFolder: MIGRATIONS_DIR });
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_ID]);
    }
  } finally {
    client.release();
  }
}
