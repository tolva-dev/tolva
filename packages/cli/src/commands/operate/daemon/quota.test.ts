import type { ForgeQuota } from '@tolva/forge';
import { describe, expect, it } from 'vitest';
import { pausedUntil, quotasOf } from './quota.ts';

const quota = (key: string, observedAt: string, remaining = 10): ForgeQuota => ({
  key,
  limit: 5000,
  remaining,
  resetAt: '2026-12-01T11:00:00Z',
  observedAt,
});

describe('quotasOf', () => {
  it('keeps the newest reading per credential, sorted by credential', () => {
    const readers = [
      () => quota('b', '2026-12-01T10:05:00Z'),
      undefined,
      () => quota('a', '2026-12-01T10:09:00Z', 3),
      () => undefined,
      () => quota('a', '2026-12-01T10:01:00Z', 7),
    ];
    expect(quotasOf(readers)).toEqual([
      quota('a', '2026-12-01T10:09:00Z', 3),
      quota('b', '2026-12-01T10:05:00Z'),
    ]);
  });
});

describe('pausedUntil', () => {
  const now = new Date('2026-12-01T10:30:00Z');

  it.each([
    ['an exhausted quota pauses until it resets', () => quota('a', 'x', 0), '2026-12-01T11:00:00Z'],
    ['a quota with calls left does not pause', () => quota('a', 'x', 1), undefined],
    ['no reading does not pause', () => undefined, undefined],
  ])('%s', (_case, reader, until) => {
    expect(pausedUntil(reader, now)).toBe(until);
  });
});
