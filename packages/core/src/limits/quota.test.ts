import { describe, expect, it } from 'vitest';
import { quotaLimit, quotaPaused } from './quota.ts';
import type { TierName } from '../flow/tiers.ts';

const now = new Date('2026-12-01T00:00:00Z');
const quota = (remaining: number, resetAt = '2026-12-01T01:00:00Z') => ({
  key: 'k',
  limit: 1000,
  remaining,
  resetAt,
  observedAt: now.toISOString(),
});

describe('quotaLimit', () => {
  it.each<[string, ReturnType<typeof quota> | undefined, TierName, string | undefined]>([
    ['no quota', undefined, 'improve', undefined],
    ['plenty left', quota(500), 'improve', undefined],
    ['inside the reserve, low tier', quota(100), 'improve', 'quota'],
    ['inside the reserve, merge-ready', quota(100), 'merge-ready', undefined],
    ['inside the reserve, people waiting', quota(50), 'people-waiting', undefined],
    ['exhausted, merge-ready', quota(0), 'merge-ready', 'quota'],
    ['exhausted but reset', quota(0, '2026-11-30T23:59:00Z'), 'improve', undefined],
  ])('%s', (_, given, tier, expected) => {
    expect(quotaLimit(given, tier, 0.1, now)).toBe(expected);
  });

  it('takes the reserve from the owner', () => {
    expect(quotaLimit(quota(150), 'revise', 0.2, now)).toBe('quota');
    expect(quotaLimit(quota(150), 'revise', 0, now)).toBeUndefined();
  });
});

describe('quotaPaused', () => {
  it('pauses only an exhausted quota before its reset', () => {
    expect(quotaPaused(quota(0), now)).toBe(true);
    expect(quotaPaused(quota(1), now)).toBe(false);
    expect(quotaPaused(quota(0, '2026-11-30T00:00:00Z'), now)).toBe(false);
    expect(quotaPaused(undefined, now)).toBe(false);
  });
});
