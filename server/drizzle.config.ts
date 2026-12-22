import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

// loadEnvFile throws when the file is missing, and there is no .env in CI or on Railway.
if (existsSync('../.env')) process.loadEnvFile('../.env');

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
});
