import { defineConfig } from 'vitest/config';
import { WORKERS } from './test/test-db.js';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    globalSetup: ['test/global-setup.ts'],
    // One database per worker: see test/test-db.ts.
    maxWorkers: WORKERS,
  },
});
