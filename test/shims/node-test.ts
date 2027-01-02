// Vitest compatibility shim for Node's built-in test runner (`node:test`).
//
// The test suites in this repo were written against `node:test` + `node:assert/strict`.
// Rather than rewrite hundreds of assertions, `vitest.config.ts` aliases `node:test`
// to this module so the existing suites run unchanged under Vitest (watch, coverage, UI).
import { test as vitestTest, beforeAll, afterAll } from 'vitest';

// `import test from 'node:test'` — default export is the test function.
export default vitestTest;

// `import { test } from 'node:test'` — named export, same function.
export const test = vitestTest;

// `node:test`'s top-level `before`/`after` map to Vitest's file-level hooks.
export const before = beforeAll;
export const after = afterAll;
