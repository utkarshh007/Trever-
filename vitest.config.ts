import { defineConfig } from 'vitest/config';
import path from 'node:path';

// Standalone Vitest config (kept separate from vite.config.ts so the React/Tailwind
// plugins don't load in the Node test environment).
//
// The existing suites are written against Node's built-in `node:test` runner. These
// aliases redirect those imports to thin Vitest-backed shims (see test/shims/), so every
// suite runs under Vitest without edits. Remove the aliases if/when the tests are
// migrated to Vitest's own `describe/it/expect` API.
export default defineConfig({
  resolve: {
    alias: {
      'node:test': path.resolve(import.meta.dirname, 'test/shims/node-test.ts'),
      'node:assert/strict': path.resolve(import.meta.dirname, 'test/shims/node-assert-strict.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'server.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/utils/**/*.ts', 'server.ts'],
      exclude: ['src/**/*.test.ts', '**/*.d.ts'],
    },
  },
});
