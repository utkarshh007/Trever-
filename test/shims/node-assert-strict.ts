// Vitest compatibility shim for Node's strict assertions (`node:assert/strict`).
// Aliased from `node:assert/strict` in `vitest.config.ts`. See ./node-test.ts for why.
//
// Only the assertion methods actually used by the suites are implemented. Each maps to
// the closest Vitest `expect` matcher; the optional trailing `message` argument that
// `node:assert` accepts is forwarded to `expect` where supported.
import { expect } from 'vitest';

const assert = {
  // strict equality (node:assert/strict uses ===, matched by Object.is-based toBe)
  equal: (actual: unknown, expected: unknown, message?: string) =>
    expect(actual, message).toBe(expected),
  notEqual: (actual: unknown, expected: unknown, message?: string) =>
    expect(actual, message).not.toBe(expected),

  // truthiness
  ok: (value: unknown, message?: string) => expect(value, message).toBeTruthy(),

  // deep structural equality
  deepEqual: (actual: unknown, expected: unknown, message?: string) =>
    expect(actual, message).toEqual(expected),
  notDeepEqual: (actual: unknown, expected: unknown, message?: string) =>
    expect(actual, message).not.toEqual(expected),

  // regexp matching
  match: (value: string, re: RegExp, message?: string) => expect(value, message).toMatch(re),
  doesNotMatch: (value: string, re: RegExp, message?: string) =>
    expect(value, message).not.toMatch(re),

  // throwing behaviour
  throws: (fn: () => unknown, message?: string) => expect(fn, message).toThrow(),
  doesNotThrow: (fn: () => unknown, message?: string) => expect(fn, message).not.toThrow(),
};

// `import assert from 'node:assert/strict'` — default export is the assert object.
export default assert;
