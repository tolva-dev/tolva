import { describe, expect, it } from 'vitest';
import { spentByAll } from '../limits/spent.ts';
import { billedReport, subscription } from './billing.fixtures.ts';
import { billingModeOf, meteredCostUsd } from './billing.ts';
import { usageSummary } from './summary.ts';

const usage = { inputTokens: 100, outputTokens: 10, costUsd: 2 };

const flat = billedReport('2026-12-01T00:00:00.000Z', usage, subscription('weekly', 10));
const metered = billedReport('2026-12-02T00:00:00.000Z', usage, { mode: 'metered' });
const older = billedReport('2026-12-03T00:00:00.000Z', usage);

const payloadOf = (event: typeof flat) => (event.kind === 'agent/report' ? event.payload : never());

function never(): never {
  throw new Error('not an agent/report');
}

describe('billing', () => {
  it.each([
    ['a subscription call', flat, 'subscription', 0],
    ['a metered call', metered, 'metered', 2],
    ['a report from before modes were recorded', older, 'metered', 2],
  ])('prices %s', (_, event, mode, usd) => {
    expect(billingModeOf(payloadOf(event))).toBe(mode);
    expect(meteredCostUsd(payloadOf(event))).toBe(usd);
  });

  it("reads the mode from a report's contract reports when the payload has none", () => {
    const payload = {
      ...payloadOf(older),
      reports: [{ run: { billing: { mode: 'subscription' } } }],
    };
    expect(billingModeOf(payload as ReturnType<typeof payloadOf>)).toBe('subscription');
  });

  it('counts subscription calls but no money against budgets and in the summary', () => {
    const events = [flat, metered, older];
    expect(spentByAll(events)).toEqual({ calls: 3, costUsd: 4 });
    const summary = usageSummary(events, '');
    expect(summary.totals).toMatchObject({ calls: 3, costUsd: 4 });
    expect(summary.billing.subscription).toMatchObject({ calls: 1, inputTokens: 100, costUsd: 0 });
    expect(summary.billing.metered).toMatchObject({ calls: 2, costUsd: 4 });
  });
});
