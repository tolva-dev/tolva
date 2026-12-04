import { writeEffect, type IsTestFile } from '@tolva/core';
import { git } from '../../../runtime/git/git.ts';
import { throwFailure } from '../../../runtime/writer/writer.ts';
import type { ImplementContext } from './implement-context.ts';
import { idsOf, type Implementation, type ImplementRun } from './implement-run.ts';
import type { PlannedIssue } from './planned-issue.ts';
import { replanWrites, type OverBudget } from './replan-writes.ts';

/** Pure: the item's diff budget: its plan's, lowered by the work type's configured limit. */
export function budgetOf(planned: PlannedIssue, limit?: number): number | undefined {
  const budgets = [planned.diffBudget, limit].filter((each) => each !== undefined);
  return budgets.length === 0 ? undefined : Math.min(...budgets);
}

/** How far the worktree's change went over the budget, or undefined when it did not. */
export async function overBudget(
  path: string,
  budget: number | undefined,
  isTest: IsTestFile,
): Promise<OverBudget | undefined> {
  if (budget === undefined) return undefined;
  const lines = await productLines(path, isTest);
  return lines > budget ? { lines, budget } : undefined;
}

/** Changed lines of product code in the worktree against its head: test files do not count. */
export async function productLines(path: string, isTest: IsTestFile): Promise<number> {
  await git(path, ['add', '--all', '--intent-to-add']);
  const numstat = await git(path, ['diff', '--numstat', 'HEAD']);
  return numstat
    .split('\n')
    .map((line) => line.split('\t'))
    .filter(([, , file]) => file !== undefined && !isTest(file))
    .reduce((sum, [added, removed]) => sum + (Number(added) || 0) + (Number(removed) || 0), 0);
}

/** Sends the idea back to planning: no pull request, the issue `tolva:replan`, the plan cleared. */
export async function replan(
  context: ImplementContext,
  over: OverBudget,
  run: ImplementRun,
): Promise<Implementation> {
  const idea = await run.forge.issue(context.planned.idea, 'issue');
  const records = await run.writer.write(replanWrites(context.planned.issue, idea, over));
  throwFailure(records);
  const reason = `changed ${over.lines} lines of code, over its diff budget of ${over.budget}`;
  return {
    round: { ...idsOf(context.planned), outcome: 'replan', reason },
    effects: records.map(writeEffect),
  };
}
