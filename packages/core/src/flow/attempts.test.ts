import { describe, expect, it } from 'vitest';
import { pickAttempt, type AttemptScore } from './attempts.ts';

const score = (index: number, extra: Partial<AttemptScore> = {}): AttemptScore => ({
  index,
  passed: true,
  newSignals: 0,
  diffLines: 10,
  ...extra,
});

describe('pickAttempt', () => {
  it.each<[string, AttemptScore[], number | undefined]>([
    ['nothing attempted', [], undefined],
    ['a passing gate first', [score(0, { passed: false, diffLines: 1 }), score(1)], 1],
    ['then the fewest new signals', [score(0, { newSignals: 2 }), score(1, { diffLines: 99 })], 1],
    [
      'a measured attempt over one whose signals are unknown',
      [score(0, { newSignals: undefined, diffLines: 1 }), score(1, { newSignals: 3 })],
      1,
    ],
    [
      'the smaller diff when no signals are known',
      [score(0, { newSignals: undefined, diffLines: 30 }), score(1, { newSignals: undefined })],
      1,
    ],
    ['then the smallest product diff', [score(0, { diffLines: 30 }), score(1)], 1],
    ['then the earliest', [score(1), score(0)], 0],
    [
      'the best failure when none passes',
      [score(0, { passed: false, newSignals: 1 }), score(1, { passed: false })],
      1,
    ],
  ])('%s', (_, scores, expected) => {
    expect(pickAttempt(scores)?.index).toBe(expected);
  });
});
