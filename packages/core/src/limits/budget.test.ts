import { describe, expect, it } from 'vitest';
import { callBudgetOf, dailyBudgetsOf, type BudgetConfig } from './budget.ts';
import { lowered } from './lower.ts';

describe('lowered', () => {
  it.each([
    [undefined, undefined, undefined],
    [10, undefined, 10],
    [undefined, 5, 5],
    [10, 5, 5],
    [10, 20, 10],
  ])('owner %s, repository %s: %s', (owner, repo, expected) => {
    expect(lowered(owner, repo)).toBe(expected);
  });
});

describe('callBudgetOf', () => {
  it.each<[string, BudgetConfig | undefined, BudgetConfig | undefined, object]>([
    ['the default: twenty minutes, no cost limit', undefined, undefined, { timeoutMs: 1_200_000 }],
    [
      'the owner over the default',
      { timeoutMs: 60_000, maxCostUsd: 2 },
      undefined,
      { timeoutMs: 60_000, maxCostUsd: 2 },
    ],
    [
      'the kind over the owner general budget',
      { timeoutMs: 60_000, kinds: { review: { timeoutMs: 30_000 } } },
      undefined,
      { timeoutMs: 30_000 },
    ],
    [
      'another kind keeps the general budget',
      { timeoutMs: 60_000, kinds: { refute: { timeoutMs: 30_000 } } },
      undefined,
      { timeoutMs: 60_000 },
    ],
    [
      'a repository lowering the owner',
      { maxCostUsd: 2 },
      { maxCostUsd: 1 },
      { timeoutMs: 1_200_000, maxCostUsd: 1 },
    ],
    [
      'a repository never raising it',
      { maxCostUsd: 2 },
      { maxCostUsd: 5, timeoutMs: 1e9 },
      { timeoutMs: 1_200_000, maxCostUsd: 2 },
    ],
    [
      'a repository setting a cost the owner left open',
      undefined,
      { maxCostUsd: 0.5 },
      { timeoutMs: 1_200_000, maxCostUsd: 0.5 },
    ],
    [
      'a repository kind lowering the owner kind',
      { kinds: { review: { timeoutMs: 600_000 } } },
      { kinds: { review: { timeoutMs: 300_000 } } },
      { timeoutMs: 300_000 },
    ],
  ])('%s', (_, owner, repo, expected) => {
    expect(callBudgetOf('review', owner, repo)).toEqual(expected);
  });
});

describe('dailyBudgetsOf', () => {
  it.each<[string, BudgetConfig | undefined, BudgetConfig | undefined, object]>([
    ['none by default', undefined, undefined, { repository: {}, kind: {} }],
    [
      'the repository total and the kind apart',
      { daily: { costUsd: 10, kinds: { review: { calls: 20 } } } },
      undefined,
      { repository: { costUsd: 10 }, kind: { calls: 20 } },
    ],
    [
      'each lowered by the repository, never raised',
      { daily: { costUsd: 10, kinds: { review: { calls: 20 } } } },
      { daily: { costUsd: 20, calls: 5, kinds: { review: { calls: 10 } } } },
      { repository: { costUsd: 10, calls: 5 }, kind: { calls: 10 } },
    ],
  ])('%s', (_, owner, repo, expected) => {
    expect(dailyBudgetsOf('review', owner, repo)).toEqual(expected);
  });
});
