import type { Signal } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { branchFor, choose, type Candidate } from './select.ts';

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

  it('skips rules with an open improvement and lets a cool-down expire', () => {
    const closedAt = '2026-10-01T00:00:00Z';
    const pulls = {
      open: [branchFor('a/open')],
      closed: [{ headRef: branchFor('a/old'), merged: false, closedAt }],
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
