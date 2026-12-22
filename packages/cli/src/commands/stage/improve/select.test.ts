import type { CheckReport, Signal } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { branchFor, candidatesOf, choose, type Candidate } from './select.ts';

const settings = { wip: 2, cooldownDays: 30, budgets: {} };
const now = new Date('2026-11-29T00:00:00Z');

function candidate(rule: string, overrides: Partial<Candidate> = {}): Candidate {
  const signal = { fingerprint: rule, severity: 'medium' } as Signal;
  return {
    rule,
    summary: rule,
    module: 'm',
    weight: 'normal',
    status: 'ok',
    value: 1,
    signals: [signal],
    fixer: 'deterministic',
    ...overrides,
  };
}

describe('choose', () => {
  it('prefers indicator pressure, then the aspect weight', () => {
    const picked = (candidates: Candidate[]) =>
      choose(candidates, { open: [], closed: [] }, settings, now).candidate?.rule;
    expect(
      picked([
        candidate('a/ok', { weight: 'critical' }),
        candidate('a/breach', { status: 'breach', weight: 'low' }),
      ]),
    ).toBe('a/breach');
    expect(
      picked([candidate('a/low', { weight: 'low' }), candidate('a/high', { weight: 'high' })]),
    ).toBe('a/high');
  });

  it('breaks a tie in the score by the hotspot score, and only a tie', () => {
    const picked = (candidates: Candidate[]) =>
      choose(candidates, { open: [], closed: [] }, settings, now).candidate?.rule;
    expect(picked([candidate('a/cold'), candidate('a/hot', { hotspot: 40 })])).toBe('a/hot');
    const pressing = candidate('a/near', { status: 'near' });
    expect(picked([candidate('a/hot', { hotspot: 100 }), pressing])).toBe('a/near');
  });

  it('skips rules with an open improvement and lets a cool-down expire', () => {
    const closedAt = '2026-10-01T00:00:00Z';
    const pulls = {
      open: [branchFor('a/open')],
      closed: [{ number: 1, headRef: branchFor('a/old'), merged: false, closedAt }],
    };
    expect(
      choose([candidate('a/open'), candidate('a/old')], pulls, settings, now).candidate?.rule,
    ).toBe('a/old');
  });

  it('keeps each module within its budget of open improvements', () => {
    const pulls = { open: [branchFor('m/held')], closed: [] };
    const candidates = [
      candidate('m/next', { status: 'breach' }),
      candidate('o/other', { module: 'o' }),
    ];
    expect(choose(candidates, pulls, settings, now).candidate?.rule).toBe('o/other');
    const wider = { ...settings, budgets: { m: 2 } };
    expect(choose(candidates, pulls, wider, now).candidate?.rule).toBe('m/next');
    expect(choose([candidates[0] as Candidate], pulls, settings, now).reason).toContain(
      'module budgets',
    );
  });

  it('names branches after the rule', () => {
    expect(branchFor('ci/Retired_Runner')).toBe('tolva/improve/ci-retired-runner');
  });
});

describe('candidatesOf', () => {
  const signals = ['f1', 'f2', 'f3', 'f4', 'f5', 'f6'].map(
    (fingerprint) => ({ fingerprint, module: 'm', fixable: 'agent' }) as Signal,
  );
  const report = {
    aspects: [
      {
        aspect: 'maintainability',
        weight: 'normal',
        indicators: [{ id: 'm/rule', summary: 's', status: 'ok', value: 50, signals }],
      },
    ],
    modules: [],
  } as unknown as CheckReport;
  const briefs = new Map([['m/rule', 'brief']]);
  const fingerprintsOf = (candidates: Candidate[]) =>
    candidates.map((each) => each.signals.map((signal) => signal.fingerprint));

  it('takes the first five agent signals, or as many as the rule policy batches', () => {
    expect(fingerprintsOf(candidatesOf(report, briefs))).toEqual([['f1', 'f2', 'f3', 'f4', 'f5']]);
    const policy = { batch: 1, changes: 'tests' as const };
    const batched = candidatesOf(report, briefs, new Map([['m/rule', policy]]));
    expect(batched).toMatchObject([{ fixer: 'agent', brief: 'brief', policy }]);
    expect(fingerprintsOf(batched)).toEqual([['f1']]);
  });

  it('leaves agent signals without a brief out', () => {
    expect(candidatesOf(report, new Map())).toEqual([]);
  });
});
