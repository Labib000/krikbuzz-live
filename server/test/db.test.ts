import { afterAll, describe, expect, it } from 'vitest';
import { createDb } from '../src/db/client.js';
import { runMigrations } from '../src/db/migrate.js';
import { TEST_DATABASE_URL } from './test-db.js';

const { pool } = createDb(TEST_DATABASE_URL);
afterAll(() => pool.end());

describe('migrations', () => {
  it('create every table', async () => {
    const { rows } = await pool.query<{ t: string }>(
      `SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public' ORDER BY 1`,
    );
    expect(rows.map((r) => r.t)).toEqual([
      'balls', 'chat_messages', 'innings_summaries', 'matches', 'predictions', 'users',
    ]);
  });

  it('are safe to run again from two instances at once', async () => {
    await expect(Promise.all([runMigrations(pool), runMigrations(pool)])).resolves.toBeDefined();
  });
});
