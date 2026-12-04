import { describe, expect, it } from 'vitest';
import { conclusionOf, statusState } from './checks.ts';

describe('conclusionOf', () => {
  it.each([
    ['success', false, 'success'],
    ['failed', false, 'failure'],
    ['failed', true, 'neutral'],
    ['canceled', false, 'failure'],
    ['skipped', false, 'skipped'],
    ['manual', false, 'skipped'],
    ['running', false, 'pending'],
    ['created', false, 'pending'],
    ['waiting_for_resource', false, 'pending'],
  ])('maps %s (allowed to fail: %s) to %s', (status, allowed, expected) => {
    expect(conclusionOf(status, allowed)).toBe(expected);
  });
});

describe('statusState', () => {
  it.each([
    ['pending', 'pending'],
    ['failure', 'failed'],
    ['success', 'success'],
    ['neutral', 'success'],
    ['skipped', 'success'],
  ] as const)('posts %s as %s', (state, expected) => {
    expect(statusState(state)).toBe(expected);
  });
});
