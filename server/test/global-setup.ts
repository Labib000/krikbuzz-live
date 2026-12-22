import pg from 'pg';
import { createDb } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrate.js';
import { WORKERS, workerDatabaseUrl } from './test-db.js';

/** Runs once before all tests: recreates each worker's database and applies the real migrations. */
export default async function setup() {
  await Promise.all(Array.from({ length: WORKERS }, (_, i) => resetDatabase(workerDatabaseUrl(i + 1))));
}

async function resetDatabase(databaseUrl: string) {
  const url = new URL(databaseUrl);
  const name = url.pathname.slice(1);
  // This drops the database, so refuse anything that isn't clearly a test one.
  if (!/^[a-z_]+_test_\d+$/.test(name)) throw new Error(`Refusing to reset "${name}": not a test database`);

  url.pathname = '/postgres';
  const admin = new pg.Client({ connectionString: url.toString() });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  // template0 is never in use, so several databases can be created at the same time.
  await admin.query(`CREATE DATABASE ${name} TEMPLATE template0`);
  await admin.end();

  const { pool } = createDb(databaseUrl);
  await runMigrations(pool);
  await pool.end();
}
