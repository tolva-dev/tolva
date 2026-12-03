import { describe, expect, it } from 'vitest';
import { scoredModules } from './aspect-scores.fixtures.ts';
import { commitSteps, scoredIndicators } from './aspect-steps.ts';

const indicators = scoredIndicators(scoredModules, { maintainability: 'critical' });
const entry = (commit: string, values: Record<string, number>) => ({
  ...{ commit, recordedAt: 't', values },
});

describe('scoredIndicators', () => {
  it('reads each rule as an indicator with its direction, unit, weight, and tolerance', () => {
    expect(
      indicators.map(({ id, direction, unit, weight, tolerance }) => [
        id,
        direction,
        unit,
        weight,
        tolerance,
      ]),
    ).toEqual([
      ['lint/x', 'down', 'signals', 'critical', 0],
      ['metrics/code-lines', 'down', 'lines', 'critical', null],
      ['coverage/lines', 'up', 'percent', 'critical', 0],
      ['perf/slow', 'down', 'signals', 'normal', 3],
    ]);
  });
});

describe('commitSteps', () => {
  it.each([
    ['a signal count going down', { 'lint/x': 4 }, { 'lint/x': 3 }, { 'lint/x': 3 }],
    [
      'a value going up',
      { 'coverage/lines': 50 },
      { 'coverage/lines': 51 },
      { 'coverage/lines': 3 },
    ],
    ['a move capped at three scales', { 'lint/x': 9 }, { 'lint/x': 1 }, { 'lint/x': 9 }],
    [
      'raw lines by their unit scale',
      { 'metrics/code-lines': 0 },
      { 'metrics/code-lines': 50 },
      { 'metrics/code-lines': -1.5 },
    ],
    ['an indicator one side did not record', { 'lint/x': 4 }, { 'perf/slow': 2 }, {}],
  ])('scores %s against the commit before', (_, before, after, scores) => {
    const steps = commitSteps([entry('a', before), entry('b', after)], indicators, {});
    expect(steps.map((step) => step.scores)).toEqual([{}, scores]);
  });
});

describe('commitSteps of size-like indicators', () => {
  const sized = indicators.map((indicator) =>
    indicator.id === 'metrics/code-lines' || indicator.id === 'lint/x'
      ? { ...indicator, kind: 'size' as const }
      : indicator,
  );
  const grow = (lint: number) => [
    entry('a', { 'metrics/code-lines': 1000, 'lint/x': 10 }),
    entry('b', { 'metrics/code-lines': 1100, 'lint/x': lint }),
  ];

  it.each([
    ['growth at the earlier density as even', 11, { 'metrics/code-lines': 0, 'lint/x': 0 }],
    ['growth denser than before as worse', 12, { 'metrics/code-lines': 0, 'lint/x': -3 }],
  ])('scores %s', (_, lint, scores) => {
    const [, step] = commitSteps(grow(lint), sized, {});
    expect(step?.scores).toEqual(
      Object.fromEntries(Object.entries(scores).map(([id, score]) => [id, expect.closeTo(score)])),
    );
  });

  it('scores them by absolute moves when the policy lists no size-like indicator', () => {
    const [, step] = commitSteps(grow(11), sized, { normalize: { indicators: [] } });
    expect(step?.scores).toMatchObject({ 'lint/x': -3 });
  });
});
