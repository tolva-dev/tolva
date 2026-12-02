import type { CheckReport, Module, Signal } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { describe, expect, it } from 'vitest';
import { issueBody } from '../../../runtime/issues/issues.ts';
import { ledgerLabel, planDraft, ruleDraft } from './body.ts';
import { planLedger, type LedgerInputs } from './plan.ts';

describe('planLedger', () => {
  it.each<{ name: string; inputs: Partial<LedgerInputs>; plan: string[] }>([
    { name: 'nothing', inputs: {}, plan: [] },
    {
      name: 'a new report-only rule',
      inputs: { report: report([leak]) },
      plan: ['ledger/rule/demo/leak created'],
    },
    {
      name: 'a fixable rule',
      inputs: { report: report([{ ...leak, fixable: 'agent' }]) },
      plan: [],
    },
    {
      name: 'a rule already in the ledger',
      inputs: { open: [ledgerIssue(4, [leak])], report: report([leak]) },
      plan: ['ledger/rule/demo/leak unchanged #4'],
    },
    {
      name: 'a rule with new signals',
      inputs: {
        open: [ledgerIssue(4, [leak])],
        report: report([leak, { ...leak, message: 'two' }]),
      },
      plan: ['ledger/rule/demo/leak updated #4'],
    },
    {
      name: 'a rule whose signals are gone',
      inputs: { open: [ledgerIssue(4, [leak])] },
      plan: ['ledger/rule/demo/leak closed #4'],
    },
    {
      name: 'a rule of a skipped module',
      inputs: {
        open: [ledgerIssue(4, [leak])],
        report: report([], [{ id: 'demo', status: 'skipped' }]),
      },
      plan: [],
    },
    {
      name: 'a rule reading a skipped provider of a module that ran',
      inputs: {
        open: [ledgerIssue(4, [leak])],
        report: report(
          [],
          [{ id: 'demo', status: 'ran', skippedProviders: [{ id: 'scan', reason: 'missing' }] }],
        ),
      },
      plan: [],
    },
    {
      name: 'a rule whose skipped provider a fallback stood in for',
      inputs: {
        open: [ledgerIssue(4, [leak])],
        modules: [withFallback],
        report: report(
          [],
          [{ id: 'demo', status: 'ran', skippedProviders: [{ id: 'scan', reason: 'missing' }] }],
        ),
      },
      plan: ['ledger/rule/demo/leak closed #4'],
    },
    {
      name: 'planned work',
      inputs: { planned: [{ id: 'p1', title: 'Split the parser', summary: 'Planned in #3' }] },
      plan: ['ledger/plan/p1 created'],
    },
  ])('plans $name', ({ inputs, plan }) => {
    const steps = planLedger({
      open: [],
      report: report([]),
      modules: [demo],
      planned: [],
      ...inputs,
    });
    expect(
      steps.map((s) =>
        [s.fingerprint, s.outcome, s.number && `#${s.number}`].filter(Boolean).join(' '),
      ),
    ).toEqual(plan);
  });
});

describe('ruleDraft', () => {
  it('lists the signals by location under the ledger label', () => {
    const draft = ruleDraft({
      rule: 'demo/leak',
      module: 'demo',
      signals: [
        { ...leak, location: { path: 'b.env', startLine: 3 }, message: 'token' },
        {
          ...leak,
          location: null,
          target: { kind: 'package', id: 'left-pad' },
          message: 'unknown',
        },
      ],
    });
    expect(draft).toMatchObject({
      fingerprint: 'ledger/rule/demo/leak',
      title: 'Report: demo/leak',
      labels: [ledgerLabel],
    });
    expect(draft.body).toContain(
      '`demo/leak` (module `demo`) has 2 signals that tolva cannot fix.',
    );
    expect(draft.body).toContain('- `b.env:3`: token\n- `package:left-pad`: unknown\n');
  });

  it('shows the first hundred signals', () => {
    const signals = Array.from({ length: 102 }, (_, index) => ({ ...leak, message: `m${index}` }));
    expect(ruleDraft({ rule: 'demo/leak', module: 'demo', signals }).body).toContain(
      '- and 2 more',
    );
  });

  it('fingerprints planned work by its id', () => {
    expect(planDraft({ id: 'p1', title: 'T', summary: 'S' }).fingerprint).toBe('ledger/plan/p1');
  });
});

const leak: Signal = {
  rule: 'demo/leak',
  module: 'demo',
  severity: 'high',
  target: { kind: 'file', id: 'a.env' },
  location: { path: 'a.env', startLine: 1 },
  message: 'secret',
  value: {},
  fingerprint: 'f1',
  fixable: 'none',
};

const demo = {
  id: 'demo',
  providers: [{ id: 'scan' }],
  rules: [{ id: 'demo/leak', uses: ['scan'] }],
} as Module;
const withFallback = {
  ...demo,
  providers: [{ id: 'scan' }, { id: 'backup', fallbackFor: 'scan' }],
  rules: [{ id: 'demo/leak', uses: ['scan', 'backup'] }],
} as Module;

function report(signals: Signal[], modules: CheckReport['modules'] = []): CheckReport {
  const indicator = { signals } as CheckReport['aspects'][number]['indicators'][number];
  return { modules, aspects: [{ id: 'security', weight: 'normal', indicators: [indicator] }] };
}

function ledgerIssue(number: number, signals: Signal[]): Issue {
  const draft = ruleDraft({ rule: 'demo/leak', module: 'demo', signals });
  const fields = { title: draft.title, body: issueBody(draft), labels: draft.labels };
  return { number, url: `https://github.com/o/r/issues/${number}`, state: 'open', ...fields };
}
