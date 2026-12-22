import { describe, expect, it, vi } from 'vitest';
import type { Fetch } from './http.ts';
import { retryingFetch, throttledFor } from './retry.ts';

const now = Date.parse('2026-01-01T00:00:00Z');
const answer = (status: number, headers: Record<string, string> = {}) =>
  new Response(null, { status, headers });

describe('throttledFor', () => {
  it.each([
    ['a success', answer(200), undefined],
    ['a plain 403', answer(403), undefined],
    ['Retry-After seconds', answer(429, { 'retry-after': '3' }), 3000],
    ['Retry-After on a 403', answer(403, { 'retry-after': '1' }), 1000],
    ['a Retry-After date', answer(429, { 'retry-after': 'Thu, 01 Jan 2026 00:00:05 GMT' }), 5000],
    [
      'an exhausted rate limit',
      answer(403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(now / 1000 + 7) }),
      7000,
    ],
    [
      'a GitLab exhausted rate limit',
      answer(429, { 'ratelimit-remaining': '0', 'ratelimit-reset': String(now / 1000 + 2) }),
      2000,
    ],
    ['a limit with some left', answer(403, { 'x-ratelimit-remaining': '4' }), undefined],
  ])('reads %s', (_name, response, wait) => {
    expect(throttledFor(response, now)).toBe(wait);
  });
});

describe('retryingFetch', () => {
  it('waits out a short throttle and asks once more', async () => {
    const raw = vi
      .fn<Fetch>()
      .mockResolvedValueOnce(answer(429, { 'retry-after': '2' }))
      .mockResolvedValueOnce(answer(200));
    const sleep = vi.fn(async () => undefined);
    const response = await retryingFetch(raw, { sleep, now: () => now })('u', { method: 'POST' });
    expect(response.status).toBe(200);
    expect(sleep).toHaveBeenCalledWith(2000);
    expect(raw).toHaveBeenCalledTimes(2);
  });

  it('answers a long throttle as it came, without waiting', async () => {
    const raw = vi.fn<Fetch>(async () => answer(429, { 'retry-after': '3600' }));
    const sleep = vi.fn(async () => undefined);
    expect((await retryingFetch(raw, { sleep })('u', {})).status).toBe(429);
    expect(sleep).not.toHaveBeenCalled();
    expect(raw).toHaveBeenCalledTimes(1);
  });
});
