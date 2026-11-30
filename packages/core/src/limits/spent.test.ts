import { describe, expect, it } from 'vitest';
import type { RunEvent } from '../events/run-event.ts';
import type { DailyBudgets } from './budget.ts';
import {
  costLeft,
  dayStart,
  overDailyBudget,
  overMachineBudget,
  spentByAll,
  spentToday,
  type Spent,
  type SpentToday,
} from './spent.ts';

function report(stage: string, costUsd?: number, calls?: number): RunEvent {
  const usage = { inputTokens: 1, outputTokens: 1, ...(calls !== undefined && { calls }) };
  return {
    id: 'i',
    run: 'r',
    at: '2026-11-30T09:00:00.000Z',
    v: 1,
    repo: 'o/r',
    subject: { kind: 'pull', number: 1 },
    version: 'h',
    kind: 'agent/report',
    payload: {
      stage,
      agent: 'claude',
      outcome: 'ran',
      usage: { ...usage, ...(costUsd !== undefined && { costUsd }) },
    },
  };
}

describe('dayStart', () => {
  it.each([
    ['2026-11-30T09:12:44.000Z', '2026-11-30T00:00:00.000Z'],
    ['2026-11-30T00:00:00.000Z', '2026-11-30T00:00:00.000Z'],
    ['2026-11-30T23:59:59.999Z', '2026-11-30T00:00:00.000Z'],
    ['2026-12-01T08:30:00+09:00', '2026-11-30T00:00:00.000Z'],
  ])('%s starts its day at %s', (now, start) => {
    expect(dayStart(new Date(now))).toBe(start);
  });
});

describe('spentToday', () => {
  it('sums calls and cost in total and for the kind, one call per report without a count', () => {
    const events = [report('review', 0.5, 3), report('review'), report('revise', 1)];
    expect(spentToday(events, 'review')).toEqual({
      repository: { calls: 5, costUsd: 1.5 },
      kind: { calls: 4, costUsd: 0.5 },
    });
  });
});

const spent = (repository: number, kind: number): SpentToday => ({
  repository: { calls: repository, costUsd: repository },
  kind: { calls: kind, costUsd: kind },
});

describe('overDailyBudget', () => {
  it.each<[string, SpentToday, DailyBudgets, string | undefined]>([
    ['nothing without budgets', spent(100, 100), { repository: {}, kind: {} }, undefined],
    [
      'nothing below them',
      spent(2, 1),
      { repository: { calls: 3 }, kind: { costUsd: 2 } },
      undefined,
    ],
    [
      'the repository calls once reached',
      spent(3, 1),
      { repository: { calls: 3 }, kind: {} },
      'daily budget of 3 calls for the repository spent',
    ],
    [
      'the kind cost once reached',
      spent(2, 2),
      { repository: { calls: 3 }, kind: { costUsd: 2 } },
      'daily budget of $2 for review spent',
    ],
  ])('%s', (_, today, budgets, reason) => {
    expect(overDailyBudget(today, budgets, 'review')).toBe(reason);
  });
});

describe('overDailyBudget with a cost estimate', () => {
  const budgets = { repository: { calls: 5 }, kind: { costUsd: 2 } };

  it.each<[string, Spent, string | undefined]>([
    ['nothing while the estimate fits', { calls: 2, costUsd: 0.5 }, undefined],
    [
      'the calls the estimate would exceed',
      { calls: 3, costUsd: 0 },
      'estimated 3 calls exceed what is left of the daily budget for the repository',
    ],
    [
      'the cost the estimate would exceed',
      { calls: 0, costUsd: 1.5 },
      'estimated $1.5 exceeds what is left of the daily budget for review',
    ],
  ])('%s', (_, cost, reason) => {
    expect(overDailyBudget(spent(3, 1), budgets, 'review', cost)).toBe(reason);
  });
});

describe('overMachineBudget', () => {
  it('sums every repository and stage, and stops at the machine budget', () => {
    const all = spentByAll([report('review', 1, 2), report('revise', 0.5)]);
    expect(all).toEqual({ calls: 3, costUsd: 1.5 });
    expect(overMachineBudget(all, { calls: 4 })).toBeUndefined();
    expect(overMachineBudget(all, { calls: 3 })).toBe(
      'daily budget of 3 calls for the machine spent',
    );
    expect(overMachineBudget(all, { costUsd: 2 }, { calls: 1, costUsd: 1 })).toBe(
      'estimated $1 exceeds what is left of the daily budget for the machine',
    );
  });
});

describe('costLeft', () => {
  it.each<[string, SpentToday, DailyBudgets, number | undefined]>([
    [
      'unbounded without a cost budget',
      spent(1, 1),
      { repository: { calls: 3 }, kind: {} },
      undefined,
    ],
    [
      'the smaller of what is left',
      spent(4, 1),
      { repository: { costUsd: 5 }, kind: { costUsd: 3 } },
      1,
    ],
    ['never below zero', spent(6, 1), { repository: { costUsd: 5 }, kind: {} }, 0],
  ])('%s', (_, today, budgets, left) => {
    expect(costLeft(today, budgets)).toBe(left);
  });
});
