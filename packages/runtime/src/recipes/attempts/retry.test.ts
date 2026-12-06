import { describe, expect, it } from 'vitest';
import { executeOf, recorder, resultOf, runOf, scope, step } from './attempts.fixtures.ts';
import { retry } from './retry.ts';

describe('retry', () => {
  it('runs again while the step fails and keeps the last attempt', async () => {
    const { execute, asked } = executeOf([runOf('failed'), runOf('passed'), runOf('passed')]);
    const { events, record } = recorder();
    const run = await retry({ attempts: 3, scope, record })(step, execute);
    expect(asked).toEqual([0, 1]);
    expect(run).toMatchObject({ status: 'passed', attempt: 1 });
    expect(resultOf(events)).toEqual({
      stage: 'build-implement',
      step: 'implement',
      strategy: 'retry',
      attempts: [
        { index: 0, agent: 'claude', status: 'failed' },
        { index: 1, agent: 'claude', status: 'passed' },
      ],
      chosen: 1,
    });
  });

  it('stops at the limit', async () => {
    const { execute, asked } = executeOf([runOf('failed'), runOf('failed'), runOf('failed')]);
    const run = await retry({ attempts: 2, scope, record: () => 0 })(step, execute);
    expect(asked).toEqual([0, 1]);
    expect(run.status).toBe('failed');
  });

  it('skips the attempts the budget has no room for, asking with the costliest so far', async () => {
    const { execute, asked } = executeOf([runOf('failed', 3), runOf('failed')]);
    const { events, record } = recorder();
    const costs: number[] = [];
    const budget = (cost: { costUsd: number }) => {
      costs.push(cost.costUsd);
      return 'over the review budget';
    };
    await retry({ attempts: 3, scope, record, budget })(step, execute);
    expect(asked).toEqual([0]);
    expect(costs).toEqual([3]);
    expect(resultOf(events)?.skipped).toEqual({ attempts: 2, reason: 'over the review budget' });
  });
});
