import type { EventDraft } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import type { Config } from '../config/config.ts';
import { eventRecorder } from '../history/events.ts';
import { attemptBudget, dailyBudgetLimit, taskBudget } from './budget.ts';

const now = new Date('2026-11-30T12:00:00.000Z');
const scope = { repo: 'o/r', work: 'review' };

function contextWith(config: Partial<Config>, costs: number[] = []) {
  const events = eventRecorder(undefined, 'RUN', () => now);
  costs.map(reportOf).forEach(events.record);
  return { config: { repo: undefined, owner: undefined, issues: [], ...config }, events };
}

function reportOf(costUsd: number): EventDraft {
  return {
    repo: 'o/r',
    subject: { kind: 'pull', number: 1 },
    version: 'h',
    kind: 'agent/report',
    payload: {
      stage: 'review',
      agent: 'claude',
      outcome: 'ran',
      usage: { calls: 1, inputTokens: 1, outputTokens: 1, costUsd },
    },
  };
}

describe('taskBudget', () => {
  it.each<[string, Partial<Config>, object]>([
    ['the default', {}, { timeoutMs: 1_200_000 }],
    [
      'the owner budget for the kind',
      {
        owner: { agents: { budget: { maxCostUsd: 2, kinds: { review: { timeoutMs: 60_000 } } } } },
      },
      { timeoutMs: 60_000, maxCostUsd: 2 },
    ],
    [
      'review.budgetMinutes lowering the review timeout',
      { repo: { review: { budgetMinutes: 5 } } },
      { timeoutMs: 300_000 },
    ],
    [
      'review.budgetMinutes never raising it',
      {
        owner: { agents: { budget: { timeoutMs: 60_000 } } },
        repo: { review: { budgetMinutes: 5 } },
      },
      { timeoutMs: 60_000 },
    ],
  ])('%s', (_, config, budget) => {
    expect(taskBudget(contextWith(config), 'review')).toEqual(budget);
  });

  it('caps the call’s cost by what the day has left', () => {
    const owner = { agents: { budget: { maxCostUsd: 2, daily: { costUsd: 3 } } } };
    expect(taskBudget(contextWith({ owner }, [1.5]), 'review', scope, now)).toEqual({
      timeoutMs: 1_200_000,
      maxCostUsd: 1.5,
    });
  });
});

describe('dailyBudgetLimit', () => {
  it.each<[string, Partial<Config>, number[], string | undefined]>([
    ['no limit by default', {}, [5, 5], undefined],
    ['room left', { owner: { agents: { budget: { daily: { calls: 3 } } } } }, [1, 1], undefined],
    [
      'the repository calls spent',
      { owner: { agents: { budget: { daily: { calls: 2 } } } } },
      [1, 1],
      'daily budget of 2 calls for the repository spent',
    ],
    [
      'the kind cost spent, a repository lowering it',
      {
        owner: { agents: { budget: { daily: { kinds: { review: { costUsd: 10 } } } } } },
        repo: { agents: { budget: { daily: { kinds: { review: { costUsd: 2 } } } } } },
      },
      [1, 1],
      'daily budget of $2 for review spent',
    ],
  ])('%s', (_, config, costs, reason) => {
    expect(dailyBudgetLimit(contextWith(config, costs), scope, now)).toBe(reason);
  });
});

describe('attemptBudget', () => {
  const owner = { agents: { budget: { daily: { kinds: { review: { costUsd: 3 } } } } } };

  it.each<[string, number, string | undefined]>([
    ['lets an attempt that fits run', 1, undefined],
    ['stops one that would take the work past the day', 2, 'estimated $2 exceeds'],
  ])('%s', (_, costUsd, reason) => {
    const budget = attemptBudget(contextWith({ owner }, [1.5]), scope, () => now);
    const stop = budget({ calls: 1, costUsd });
    if (reason === undefined) expect(stop).toBeUndefined();
    else expect(stop).toContain(reason);
  });
});
