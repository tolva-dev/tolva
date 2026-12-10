import { usageSummary, type SubscriptionRow } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { pullEvent, squashed } from './pull.fixtures.ts';
import { windowsSection } from './subscription-parts.ts';
import { usageBody } from './view-usage.ts';

const usage = {
  calls: 1,
  inputTokens: 2000,
  outputTokens: 100,
  cacheReadTokens: 1500,
  costUsd: 0.5,
};

const report = (run: string, billing: object) =>
  pullEvent(
    'agent/report',
    { stage: 'review', agent: 'claude', outcome: 'ran', usage, billing },
    run,
  );

const flat = report('r1', { mode: 'subscription', plan: 'max' });
const metered = report('r2', { mode: 'metered' });

const window: SubscriptionRow = {
  ...{ agent: 'claude', plan: 'max', name: 'weekly', usedPercent: 85, ceiling: 90, current: true },
  ...{ resetsAt: '2026-12-10T00:00:00.000Z', observedAt: '2026-12-06T00:00:00.000Z' },
  tolva: { calls: 3, inputTokens: 4000, outputTokens: 200, risePercent: 2.5 },
};

function page(events: ReturnType<typeof pullEvent>[], rateLimits: SubscriptionRow[] = []) {
  const result = { since: '2026-11-01T00:00:00.000Z', ...usageSummary(events, ''), rateLimits };
  return squashed(usageBody({ ok: true, result }).html);
}

describe('the usage page on a subscription', () => {
  it('shows calls and tokens, the windows, and no cost', () => {
    const shown = page([flat], [window]);
    expect(shown).toContain('<h2 id="subscription">');
    expect(shown).not.toContain('Cost');
    expect(shown).toContain('<meter min="0" max="100" high="90" value="85"');
    expect(shown).toContain('<td>claude max</td>');
    expect(shown).toContain('<td class="num">2.5 pts</td>');
  });

  it('shows metered and subscription sections apart in a mixed setup', () => {
    const shown = page([flat, metered]);
    expect(shown).toContain('<h2 id="metered">');
    expect(shown).toContain('<h2 id="subscription">');
    expect(shown).toContain('<dt>Cost</dt><dd>$0.50</dd>');
  });

  it('says a window has reset since it was reported', () => {
    const html = squashed(windowsSection([{ ...window, current: false }]).html);
    expect(html).toContain('reset since (was 85%)');
    expect(windowsSection([]).html).toBe('');
  });
});
