import { describe, expect, it } from 'vitest';
import { billedReport, subscription } from './billing.fixtures.ts';
import { rateLimitWindows } from './rate-limits.ts';

const usage = (inputTokens: number) => ({ inputTokens, outputTokens: 1, calls: 1 });
const reset = '2026-12-10T00:00:00.000Z';
const now = new Date('2026-12-06T12:00:00.000Z');

describe('rate-limit windows', () => {
  it("keeps each agent's latest window with tolva's calls, tokens, and rise in it", () => {
    const events = [
      billedReport('2026-12-06T11:00:00.000Z', usage(30), subscription('weekly', 40.5, reset)),
      billedReport('2026-12-06T09:00:00.000Z', usage(20), subscription('weekly', 31, reset)),
      billedReport(
        '2026-12-01T09:00:00.000Z',
        usage(10),
        subscription('weekly', 90, '2026-12-03T00:00:00.000Z'),
      ),
      billedReport('2026-12-06T10:00:00.000Z', usage(5), { mode: 'metered' }, 'codex'),
    ];
    expect(rateLimitWindows(events, now)).toEqual([
      {
        agent: 'claude',
        plan: 'max',
        name: 'weekly',
        usedPercent: 40.5,
        resetsAt: reset,
        observedAt: '2026-12-06T11:00:00.000Z',
        current: true,
        tolva: { calls: 2, inputTokens: 50, outputTokens: 2, risePercent: 9.5 },
      },
    ]);
  });

  it.each([
    ['after its reset', subscription('weekly', 95, '2026-12-06T11:30:00.000Z'), false],
    ['five hours after a snapshot with no reset time', subscription('session', 95), false],
  ])('stops holding a window %s', (_, billing, current) => {
    const events = [billedReport('2026-12-06T06:00:00.000Z', usage(1), billing)];
    expect(rateLimitWindows(events, now)[0]?.current).toBe(current);
  });
});
