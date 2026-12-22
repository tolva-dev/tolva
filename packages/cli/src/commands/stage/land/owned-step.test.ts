import { describe, expect, it } from 'vitest';
import { ownedPolicy } from '@tolva/runtime/config/owned.ts';
import { ownedStep } from './owned-step.ts';
import type { OwnedDecision } from './owned.ts';

const now = new Date('2026-12-22T00:00:00Z');
const over = {
  kind: 'transition/over-budget',
  message: '491 changed lines exceed the budget of 300',
};
const owned = (facts: Partial<OwnedDecision> = {}): OwnedDecision => ({
  ...{ origin: 'improve', policy: ownedPolicy(), behind: 0, asked: [] },
  ...facts,
});

describe('ownedStep', () => {
  it.each([
    ['verifies a stale decision again first', owned({ behind: 3, asked: [over] }), 'update'],
    ['splits an improvement over the budget', owned({ asked: [over] }), 'oversized'],
    [
      'leaves a Build change over the budget to wait',
      owned({ origin: 'build', asked: [over] }),
      undefined,
    ],
    ['closes on the judge’s no', owned({ unjustified: 'no gain' }), 'unjustified'],
    ['closes a decision past decideAfter', owned({ since: '2026-12-20T00:00:00Z' }), 'undecided'],
    ['waits within decideAfter', owned({ since: '2026-12-21T12:00:00Z' }), undefined],
    ['waits when the forge gives no time', owned(), undefined],
    [
      'waits when decideAfter is off',
      owned({ policy: ownedPolicy({ decideAfter: null }), since: '2026-12-01T00:00:00Z' }),
      undefined,
    ],
    [
      'does not split when owned.split is off',
      owned({ policy: ownedPolicy({ split: false }), asked: [over] }),
      undefined,
    ],
  ])('%s', (_name, facts, expected) => {
    const step = ownedStep(facts, now);
    expect(step?.close?.outcome ?? step?.action).toBe(expected);
  });
});
