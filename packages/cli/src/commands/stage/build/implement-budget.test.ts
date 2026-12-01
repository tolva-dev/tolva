import { describe, expect, it } from 'vitest';
import { budgetOf } from './implement-budget.ts';
import type { PlannedIssue } from './planned-issue.ts';

const planned = (diffBudget?: number) =>
  ({
    claims: [],
    dependsOn: [],
    ...(diffBudget !== undefined && { diffBudget }),
  }) as never as PlannedIssue;

describe('budgetOf', () => {
  it.each<[string, number | undefined, number | undefined, number | undefined]>([
    ['no budget at all', undefined, undefined, undefined],
    ['the plan’s budget', 200, undefined, 200],
    ['a configured limit alone', undefined, 150, 150],
    ['the lower of the two', 200, 150, 150],
  ])('%s', (_name, plan, limit, expected) => {
    expect(budgetOf(planned(plan), limit)).toBe(expected);
  });
});
