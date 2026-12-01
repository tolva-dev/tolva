import { describe, expect, it } from 'vitest';
import { overWorkBudget, withinWork, type WorkLimit } from './work.ts';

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
