import type { Signal } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import type { Declined } from './declined.ts';
import { branchFor, choose, type Candidate } from './select.ts';
import { splitCandidates, splitsOf, withoutSplit } from './split.ts';

const rule = 'complexity/long-function';
const declined = (outcome: Declined['outcome'], fingerprints: string[], pull = 533): Declined => ({
  ...{ rule, fingerprints, outcome, pull },
  reason: 'over the diff budget: 491 changed lines exceed the budget of 300',
});
const signal = (fingerprint: string) => ({ fingerprint, severity: 'medium' }) as Signal;
const candidate: Candidate = {
  ...{ rule, summary: rule, module: 'complexity', weight: 'normal', status: 'ok', value: 2 },
  ...{ signals: [signal('7682aac2c0b83c6c'), signal('51d55a4132259071')], fixer: 'agent' },
};

describe('splitsOf', () => {
  it.each([
    ['halves the newest oversized close', [declined('oversized', ['a', 'b', 'c'])], [1]],
    ['leaves a single signal to the cool-down', [declined('oversized', ['a'])], []],
    [
      'ignores an older oversized close behind a newer outcome',
      [declined('rejected', ['a'], 600), declined('oversized', ['a', 'b'])],
      [],
    ],
  ])('%s', (_name, events, limits) => {
    expect(splitsOf(events).map((split) => split.limit)).toEqual(limits);
  });
});

describe('an oversized improvement (#533)', () => {
  const settings = { wip: 2, cooldownDays: 30, budgets: {} };
  const now = new Date('2026-12-22T00:00:00Z');
  const closed = { number: 533, headRef: branchFor(rule), merged: false };
  const pulls = { open: [], closed: [{ ...closed, closedAt: '2026-12-21T00:00:00Z' }] };

  it('is cooled down by its closed branch without a split', () => {
    expect(choose([candidate], pulls, settings, now).reason).toBeDefined();
  });

  it('is proposed again at once with half its signals', () => {
    const splits = splitsOf([
      declined(
        'oversized',
        candidate.signals.map((s) => s.fingerprint),
      ),
    ]);
    const chosen = choose(
      splitCandidates([candidate], splits),
      withoutSplit(pulls, splits),
      settings,
      now,
    );
    expect(chosen.candidate?.signals.map((s) => s.fingerprint)).toEqual(['7682aac2c0b83c6c']);
  });
});
