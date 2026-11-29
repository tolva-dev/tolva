import { describe, expect, it } from 'vitest';
import type { CheckReport } from '../signals/check.ts';
import { reportOnlyRules } from './ledger.ts';
import type { Signal } from '../signals/signal.ts';

describe('reportOnlyRules', () => {
  it.each([
    { name: 'no signals', signals: [], rules: [] },
    {
      name: 'a report-only rule',
      signals: [signal('secrets/leak', 'none')],
      rules: ['secrets/leak'],
    },
    { name: 'a fixable rule', signals: [signal('lint/style', 'deterministic')], rules: [] },
    {
      name: 'a rule mixing report-only and agent signals',
      signals: [signal('docs/link', 'none'), signal('docs/link', 'agent')],
      rules: [],
    },
    {
      name: 'several rules, ordered by id',
      signals: [signal('z/rule', 'none'), signal('a/rule', 'none'), signal('m/rule', 'agent')],
      rules: ['a/rule', 'z/rule'],
    },
  ])('lists $name', ({ signals, rules }) => {
    expect(reportOnlyRules(report(signals)).map((entry) => entry.rule)).toEqual(rules);
  });

  it('keeps every signal of a rule across indicators, with its module', () => {
    const first = signal('licenses/unknown', 'none', 'a');
    const second = signal('licenses/unknown', 'none', 'b');
    const split: CheckReport = {
      modules: [],
      aspects: [aspectWith([first]), aspectWith([second])],
    };
    expect(reportOnlyRules(split)).toEqual([
      { rule: 'licenses/unknown', module: 'demo', signals: [first, second] },
    ]);
  });
});

function report(signals: Signal[]): CheckReport {
  return { modules: [], aspects: [aspectWith(signals)] };
}

function aspectWith(signals: Signal[]): CheckReport['aspects'][number] {
  const indicator = { signals } as CheckReport['aspects'][number]['indicators'][number];
  return { id: 'security', weight: 'normal', indicators: [indicator] };
}

function signal(rule: string, fixable: Signal['fixable'], path = 'a.ts'): Signal {
  return {
    rule,
    module: 'demo',
    severity: 'low',
    target: { kind: 'file', id: path },
    location: { path },
    message: `${rule} in ${path}`,
    value: {},
    fingerprint: `${rule}:${path}`,
    fixable,
  };
}
