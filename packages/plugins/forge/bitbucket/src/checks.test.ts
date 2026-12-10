import { describe, expect, it } from 'vitest';
import { conclusionOf, statusState } from './checks.ts';
import { mergeabilityOf } from './pull-requests.ts';
import { fromHeaders } from './quota.ts';

describe('conclusionOf', () => {
  it.each([
    ['SUCCESSFUL', 'success'],
    ['FAILED', 'failure'],
    ['STOPPED', 'failure'],
    ['INPROGRESS', 'pending'],
  ])('maps %s to %s', (state, expected) => {
    expect(conclusionOf(state)).toBe(expected);
  });
});

describe('statusState', () => {
  it.each([
    ['pending', 'INPROGRESS'],
    ['failure', 'FAILED'],
    ['success', 'SUCCESSFUL'],
    ['neutral', 'SUCCESSFUL'],
    ['skipped', 'SUCCESSFUL'],
  ] as const)('posts %s as %s', (state, expected) => {
    expect(statusState(state)).toBe(expected);
  });
});

describe('mergeabilityOf', () => {
  it.each([
    ['OPEN', ['modified', 'added'], 'clean'],
    ['OPEN', ['modified', 'merge conflict'], 'conflict'],
    ['OPEN', ['remote deleted'], 'conflict'],
    ['DECLINED', [], 'blocked'],
  ] as const)('maps %s with %j to %s', (state, statuses, expected) => {
    expect(mergeabilityOf(state, [...statuses])).toBe(expected);
  });
});

describe('fromHeaders', () => {
  const now = new Date('2026-12-01T10:00:00.000Z');
  const quota = (headers: Record<string, string>) => fromHeaders(new Headers(headers), 'k', now);

  it.each([
    [{ 'x-ratelimit-limit': '1000', 'x-ratelimit-remaining': '990' }, 990],
    [{ 'x-ratelimit-limit': '1000', 'x-ratelimit-nearlimit': 'true' }, 200],
    [{ 'x-ratelimit-limit': '1000', 'x-ratelimit-nearlimit': 'false' }, 1000],
  ])('reads %o as %d left within the rolling hour', (headers, remaining) => {
    expect(quota(headers)).toEqual({
      key: 'k',
      limit: 1000,
      remaining,
      resetAt: '2026-12-01T11:00:00.000Z',
      observedAt: now.toISOString(),
    });
  });

  it('takes a reported reset and ignores answers without a limit', () => {
    const reset = {
      'x-ratelimit-limit': '1',
      'x-ratelimit-remaining': '0',
      'x-ratelimit-reset': '1764936000',
    };
    expect(quota(reset)?.resetAt).toBe('2025-12-05T12:00:00.000Z');
    expect(quota({})).toBeUndefined();
    expect(quota({ 'x-ratelimit-limit': '1000' })).toBeUndefined();
  });
});
