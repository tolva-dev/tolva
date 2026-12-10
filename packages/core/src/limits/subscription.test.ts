import { describe, expect, it } from 'vitest';
import type { RateLimitWindow } from '../usage/rate-limits.ts';
import { ceilingReason, overCeiling, subscriptionRows } from './subscription.ts';

const window = (name: string, usedPercent: number, current = true): RateLimitWindow => ({
  ...{ agent: 'claude', plan: 'max', name, usedPercent, current },
  ...{ resetsAt: '2026-12-10T00:00:00.000Z', observedAt: '2026-12-06T00:00:00.000Z' },
  tolva: { calls: 1, inputTokens: 1, outputTokens: 1, risePercent: 0 },
});

describe('subscription ceilings', () => {
  it.each([
    ['no ceilings', [window('weekly', 99)], {}, undefined],
    [
      'every window under its ceiling',
      [window('session', 79), window('weekly', 89)],
      { session: 80, weekly: 90 },
      undefined,
    ],
    ['a window that has reset', [window('weekly', 95, false)], { weekly: 90 }, undefined],
    ['a window without a ceiling', [window('weekly-opus', 99)], { weekly: 90 }, undefined],
    [
      'a window at its ceiling',
      [window('session', 10), window('weekly', 90)],
      { session: 80, weekly: 90 },
      'claude max weekly window at 90%, at or over its 90% ceiling',
    ],
  ])('with %s', (_, windows, ceilings, reason) => {
    const over = overCeiling(subscriptionRows(windows, ceilings));
    expect(over && ceilingReason(over)).toBe(reason);
  });

  it('pairs each window with its ceiling, null without one', () => {
    const rows = subscriptionRows([window('session', 5), window('weekly', 6)], { weekly: 90 });
    expect(rows.map((row) => row.ceiling)).toEqual([null, 90]);
  });
});
