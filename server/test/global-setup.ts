import pg from 'pg';
import { createDb } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrate.js';
import { TEST_DATABASE_URL } from './test-db.js';

/** Runs once before all tests: recreates the test database and applies the real migrations. */
export default async function setup() {
  const url = new URL(TEST_DATABASE_URL);
  const name = url.pathname.slice(1);
  // This drops the database, so refuse anything that isn't clearly a test one.
  if (!/^[a-z_]+_test$/.test(name)) throw new Error(`Refusing to reset "${name}": the name must end in _test`);

  url.pathname = '/postgres';
  const admin = new pg.Client({ connectionString: url.toString() });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.end();

  const { pool } = createDb(TEST_DATABASE_URL);
  await runMigrations(pool);
  await pool.end();
}
