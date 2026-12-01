import { describe, expect, it } from 'vitest';
import { overWorkBudget, withinWork, workSpend, type WorkLimit } from './work.ts';

const spent = { calls: 2, costUsd: 1 };

describe('overWorkBudget', () => {
  it.each<[string, WorkLimit, { calls: number; costUsd: number }, string | undefined]>([
    ['no limit', {}, { calls: 9, costUsd: 9 }, undefined],
    ['room left', { calls: 4, costUsd: 3 }, { calls: 2, costUsd: 2 }, undefined],
    ['too many calls', { calls: 3 }, { calls: 2, costUsd: 0 }, 'make 4 calls'],
    ['too costly', { costUsd: 2 }, { calls: 1, costUsd: 1.5 }, 'cost $2.50'],
  ])('%s', (_, limit, next, reason) => {
    const stop = overWorkBudget(limit, spent, next);
    if (reason === undefined) expect(stop).toBeUndefined();
    else expect(stop).toContain(reason);
  });
});

describe('withinWork', () => {
  it('caps each call by the work cost', () => {
    expect(withinWork({ timeoutMs: 1, maxCostUsd: 5 }, { costUsd: 2 })).toEqual({
      timeoutMs: 1,
      maxCostUsd: 2,
    });
    expect(withinWork({ timeoutMs: 1 }, {})).toEqual({ timeoutMs: 1 });
  });
});

describe('workSpend', () => {
  const ctx = {
    config: { repo: undefined, owner: undefined, issues: [] },
    events: { record: () => undefined, query: () => [] },
  };

  it('adds up every attempt of every step and stops what would exceed the limit', () => {
    const work = workSpend(ctx as never, { repo: 'o/r', work: 'improve' }, { costUsd: 3 });
    work.add({ calls: 1, costUsd: 1 });
    work.add({ calls: 2, costUsd: 1 });
    expect(work.spent()).toEqual({ calls: 3, costUsd: 2 });
    expect(work.left()).toEqual({ costUsd: 1 });
    expect(work.stop({ calls: 1, costUsd: 0.5 })).toBeUndefined();
    expect(work.stop({ calls: 1, costUsd: 2 })).toContain("over the work's budget of $3");
    expect(work.exhausted()).toBeUndefined();
    work.add({ calls: 1, costUsd: 1 });
    expect(work.exhausted()).toBe("the work's budget of $3 is spent");
  });
});
