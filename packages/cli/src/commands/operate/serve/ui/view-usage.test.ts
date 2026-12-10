import { usageSummary } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { hostile, pullEvent, squashed } from './pull.fixtures.ts';
import { subjectUsageSection, usageBody } from './view-usage.ts';

const report = (stage: string, costUsd: number, run: string) =>
  pullEvent(
    'agent/report',
    {
      ...{ stage, agent: 'claude', outcome: 'ran', model: hostile },
      usage: { calls: 1, inputTokens: 2000, outputTokens: 100, cacheReadTokens: 1500, costUsd },
    },
    run,
  );

const events = [report('review', 0.25, 'r1'), report('verify', 1, 'r2')];

describe('the usage page', () => {
  const view = {
    since: '2026-11-01T00:00:00.000Z',
    ...usageSummary(events, '2026-11-01'),
    rateLimits: [],
  };
  const page = squashed(usageBody({ ok: true, result: view }).html);

  it('shows the totals, the trend, and the top consumers', () => {
    expect(page).toContain('<dt>Cost</dt><dd>$1.25</dd>');
    expect(page).toContain('<dt>Per merged improvement</dt><dd>-</dd>');
    expect(page).toContain('<title>2026-12-01: $1.25, 2 calls</title>');
    expect(page).toMatch(
      /<td>verify<\/td><td class="num">1<\/td><td class="num">2\.0k<\/td><td class="num">1\.5k<\/td>/,
    );
  });

  it('links a subject to its page and shows a model name as text', () => {
    expect(page).toContain('href="/pull?repo=o%2Fr&amp;number=7"');
    expect(page).not.toContain('<script>');
  });

  it('says when usage could not be read', () => {
    const failed = usageBody({ ok: false, error: 'no log', missing: false }).html;
    expect(failed).toContain('Could not read usage: no log');
  });
});

describe("a subject's usage", () => {
  it('sums the calls on the subject by stage, and shows nothing without calls', () => {
    expect(squashed(subjectUsageSection(events).html)).toContain('<h2 id="model-usage">');
    expect(subjectUsageSection([]).html).toBe('');
  });
});
