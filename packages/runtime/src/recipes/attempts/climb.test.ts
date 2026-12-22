import { describe, expect, it } from 'vitest';
import { executeOf, recorder, resultOf, runOf, scope, step } from './attempts.fixtures.ts';
import { climb } from './climb.ts';

describe('climb', () => {
  it('climbs while rounds pass and keeps the last passing one', async () => {
    const { execute, asked } = executeOf([runOf('passed'), runOf('passed'), runOf('failed')]);
    const { events, record } = recorder();
    const run = await climb({ rounds: 5, scope, record })(step, execute);
    expect(asked).toEqual([0, 1, 2]);
    expect(run).toMatchObject({ status: 'passed', attempt: 1 });
    expect(resultOf(events)).toEqual({
      stage: 'build-implement',
      step: 'implement',
      strategy: 'climb',
      attempts: [
        { index: 0, agent: 'claude', status: 'passed' },
        { index: 1, agent: 'claude', status: 'passed' },
        { index: 2, agent: 'claude', status: 'failed' },
      ],
      chosen: 1,
    });
  });

  it.each([
    ['the round limit', 2, [0, 1], 'passed'],
    ['a failing first round', 3, [0], 'failed'],
  ] as const)('stops at %s', async (name, rounds, expected, status) => {
    const first = name === 'the round limit' ? 'passed' : 'failed';
    const { execute, asked } = executeOf([runOf(first), runOf('passed'), runOf('passed')]);
    const run = await climb({ rounds, scope, record: () => 0 })(step, execute);
    expect(asked).toEqual(expected);
    expect(run.status).toBe(status);
  });

  it('skips the rounds the budget has no room for', async () => {
    const { execute, asked } = executeOf([runOf('passed', 3), runOf('passed')]);
    const { events, record } = recorder();
    const budget = () => 'over the work budget';
    const run = await climb({ rounds: 3, scope, record, budget })(step, execute);
    expect(asked).toEqual([0]);
    expect(run).toMatchObject({ status: 'passed', attempt: 0 });
    expect(resultOf(events)?.skipped).toEqual({ attempts: 2, reason: 'over the work budget' });
  });
});
