import type { CheckReport } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import type { OpenEntry } from '../../decisions/live.ts';
import { cyclesOf, ringSvg } from './graph-cycles.ts';
import { hostile, pullEvent, squashed } from './pull.fixtures.ts';
import { decisionsBody } from './view-decisions.ts';
import { sinceFor } from './view-indicators.ts';
import { filterValues, logBody } from './view-log.ts';
import { limitedBody, statusBody } from './view-queue.ts';
import type { SchedulerStatus } from './queue-status.ts';
import { budgetsSection, daemonSections } from './daemon-status.ts';
import { valueTree } from './value-tree.ts';
import { html } from './html.ts';
import { tradeoffSection, type TradeoffView } from './overview-tradeoff.ts';

const decision: OpenEntry = {
  ...{ id: 'd1', repo: 'o/r', topic: 'verdict', about: 'pull/7', where: 'pull/7', number: 7 },
  ...{ question: hostile, options: ['accept', 'reject'], default: { verb: 'reject' } },
  ...{ version: 'h1', askedAt: '2026-12-01T10:00:00.000Z', live: 'open' },
  choices: [
    { verb: 'accept', argument: true, summary: 'Accept the findings' },
    { verb: 'reject', argument: false },
  ],
};

describe('the decisions inbox', () => {
  const page = squashed(
    decisionsBody({ ok: true, result: { decisions: [decision] } }, { actions: true }).html,
  );

  it('gives each answer a labelled field and a button that starts disabled', () => {
    expect(page).toContain('<label for="d0-arg">Argument');
    expect(page).toContain('<label for="d0-why">Reason');
    expect(page).toMatch(
      /<button type="submit" class="primary" name="verb" value="accept"[^>]* disabled>/,
    );
    expect(page).toContain('data-repo="o/r" data-number="7"');
    expect(page).toContain('href="/pull?repo=o%2Fr&amp;number=7"');
  });

  it('shows the question as text', () => {
    expect(page).not.toContain('<script>');
    expect(page).toContain('&lt;script&gt;');
  });

  it('says when answers are off or nothing waits', () => {
    const off = decisionsBody({ ok: true, result: { decisions: [] } }, { actions: false }).html;
    expect(off).toContain('Answers are off on this host');
    expect(off).toContain('Nothing is waiting for you.');
  });
});

describe('the run log explorer', () => {
  it('fills the limit and passes the filters on', () => {
    const values = filterValues(new URLSearchParams('kind=verdict&repo=%20o/r'));
    expect(values).toMatchObject({ kind: 'verdict', repo: 'o/r', limit: '100' });
  });

  it('lists events with their payload as escaped text and offers more when full', () => {
    const event = pullEvent('decision/asked', { topic: 'verdict', question: hostile });
    const page = logBody({ ok: true, result: { events: [event] } }, { limit: '1' }).html;
    expect(page).toContain('verdict: &lt;script&gt;');
    expect(page).toContain('&quot;question&quot;: &quot;&lt;script&gt;');
    expect(page).not.toContain('<script>');
    expect(page).toContain('href="/log?limit=2"');
  });
});

describe('the scheduler page', () => {
  it('holds a place for the status until the command exists', () => {
    const missing = statusBody({ ok: false, error: 'unknown command', missing: true }).html;
    expect(missing).toContain('once the daemon reports them through operate:status');
    const unknown = { queue: [{ kind: hostile }] } as unknown as SchedulerStatus;
    expect(statusBody({ ok: true, result: unknown }).html).toContain('<td>&lt;script&gt;');
  });

  it('shows the daemon, quota, budgets, and items when operate:status answers', () => {
    const item = { repo: 'o/r', kind: 'verify', subject: { kind: 'pull' as const, number: 7 } };
    const status: SchedulerStatus = {
      daemon: {
        ...{ pid: 1, state: 'running', alive: true, loops: ['verify'], passes: 3, errors: 0 },
        ...{ lastPassAt: null, heartbeatAt: '2026-12-01T10:00:00.000Z' },
        ...{ queue: [], running: [{ ...item, startedAt: '2026-12-01T10:00:00.000Z' }], stuck: [] },
        limited: [{ ...item, reason: hostile }],
        quotas: [{ key: 'app', limit: 5000, remaining: 120, resetAt: '2026-12-01T11:00:00Z' }],
      },
      budgets: [
        {
          scope: 'machine',
          spent: { calls: 4, costUsd: 1.5 },
          limit: { calls: 10, costUsd: null },
        },
      ],
    };
    const shown = squashed(statusBody({ ok: true, result: status }).html);
    expect(squashed(daemonSections(status.daemon).html)).toContain('120 of 5000');
    expect(squashed(budgetsSection(status).html)).toContain(
      '<td>4 of 10</td><td class="num">$1.50</td>',
    );
    expect(shown).toContain('<dt>Running</dt><dd>1</dd>');
    expect(shown).toContain('href="/pull?repo=o%2Fr&amp;number=7">o/r#7</a>');
    expect(shown).toContain('&lt;script&gt;');
    expect(shown).toContain('The queue is empty.');
    const none = statusBody({ ok: true, result: { daemon: null, budgets: [] } }).html;
    expect(none).toContain('No daemon has run on this machine;');
  });

  it('lists work held back', () => {
    const held = pullEvent('work/limited', { kind: 'verify', reason: 'budget' });
    expect(limitedBody({ ok: true, result: { events: [held] } }).html).toContain('<td>budget</td>');
  });
});

describe('valueTree', () => {
  it('renders fields, lists, and nesting as escaped markup', () => {
    const shown = valueTree({ loops: { verify: 'running' }, empty: [], [hostile]: 1 }).html;
    expect(shown).toContain('<dt>loops</dt>');
    expect(shown).toContain('None.');
    expect(shown).not.toContain('<script>');
  });
});

describe('the graph page', () => {
  const report = {
    modules: [],
    aspects: [
      {
        indicators: [
          {
            signals: [
              { rule: 'architecture/dependency-cycle', value: { members: ['a.ts', 'b.ts'] } },
              { rule: 'other', value: { members: ['only.ts'] } },
            ],
          },
        ],
      },
    ],
  } as unknown as CheckReport;

  it('reads cycles from signals whose value lists members', () => {
    expect(cyclesOf(report)).toEqual([
      { rule: 'architecture/dependency-cycle', members: ['a.ts', 'b.ts'] },
    ]);
  });

  it('draws a ring with each file titled', () => {
    const svg = ringSvg(['src/<a>.ts', 'b.ts']).html;
    expect(svg).toContain('role="img"');
    expect(svg).toContain('<title>src/&lt;a&gt;.ts</title>');
  });
});

describe('sinceFor', () => {
  it.each([
    ['30', '2026-11-01'],
    ['all', undefined],
  ])('%s days', (range, expected) => {
    expect(sinceFor(range, new Date('2026-12-01T00:00:00Z'))).toBe(expected);
  });
});

describe('the aspects panel', () => {
  const fallback = html`<p>fallback</p>`;
  const tradeoff = {
    ...{ net: 0.5, class: 'improved', commits: 2, trend: { heading: 'better' } },
    points: [
      { recordedAt: '2026-11-01T00:00:00Z', net: 0 },
      { recordedAt: '2026-11-02T00:00:00Z', net: 0.5 },
    ],
    aspects: [{ aspect: hostile, weight: 'high', score: 0.5, trend: null }],
    payers: [{ gainer: 'maintainability', gain: 1, payer: 'performance', cost: -1, opposite: 2 }],
    merges: [{ pull: 3, net: 0.5, class: 'improved', aspects: { a: 1 }, mergedAt: '2026-11-02' }],
  } as unknown as TradeoffView;

  it('shows the scores, payers, and merges when quality:tradeoff answers', () => {
    const shown = squashed(tradeoffSection({ ok: true, result: tradeoff }, fallback, 'o/r').html);
    expect(shown).toContain('class="chart"');
    expect(shown).toContain('&lt;script&gt;');
    expect(shown).toContain('maintainability +1 paid by performance -1 (2 opposite moves)');
    expect(shown).toContain('href="/pull?repo=o%2Fr&amp;number=3"');
  });

  it('falls back to the status aspects without the command', () => {
    const missing = { ok: false as const, error: 'unknown command', missing: true };
    expect(tradeoffSection(missing, fallback, 'o/r')).toBe(fallback);
  });
});
