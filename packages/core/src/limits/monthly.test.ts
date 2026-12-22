import { describe, expect, it } from 'vitest';
import { monthSpentQuery, monthStart, overMonthlyBudget } from './monthly.ts';
import { spentScope } from './spent.ts';

describe('monthStart', () => {
  it.each([
    ['2026-11-30T09:12:44.000Z', '2026-11-01T00:00:00.000Z'],
    ['2026-12-01T00:00:00.000Z', '2026-12-01T00:00:00.000Z'],
    ['2026-12-01T08:30:00+09:00', '2026-11-01T00:00:00.000Z'],
  ])('%s starts its month at %s', (now, start) => {
    expect(monthStart(new Date(now))).toBe(start);
  });
});

describe('monthSpentQuery', () => {
  it('reads the reports of one repository, or of every one, since the month started', () => {
    const now = new Date('2026-11-30T09:00:00Z');
    expect(monthSpentQuery(now, 'o/r')).toMatchObject({
      repo: 'o/r',
      kind: 'agent/report',
      since: '2026-11-01T00:00:00.000Z',
    });
    expect(monthSpentQuery(now)).not.toHaveProperty('repo');
  });
});

describe('overMonthlyBudget', () => {
  it.each([
    [{ calls: 3, costUsd: 1 }, { costUsd: 50 }, undefined, undefined],
    [
      { calls: 3, costUsd: 50 },
      { costUsd: 50 },
      undefined,
      'monthly budget of $50 for the machine spent',
    ],
    [
      { calls: 10, costUsd: 0 },
      { calls: 10 },
      undefined,
      'monthly budget of 10 calls for the machine spent',
    ],
    [
      { calls: 3, costUsd: 49 },
      { costUsd: 50 },
      { calls: 1, costUsd: 2 },
      'estimated $2 exceeds what is left of the monthly budget for the machine',
    ],
  ])('spent %o of %o with estimate %o: %s', (spent, budget, cost, reason) => {
    expect(overMonthlyBudget(spent, budget, 'the machine', cost)).toBe(reason);
  });

  it('names the scope a notification reads', () => {
    expect(spentScope('monthly budget of $50 for the machine spent')).toBe('the machine');
  });
});
