import type { EditOutcome } from '@tolva/agents';
import type { RecipeResult } from '@tolva/core';
import { recipeResultOf, type RecipeMeta } from '../../../runtime/recipes/evidence/collect.ts';
import type { RecipeOutcome } from '../../../runtime/recipes/run.ts';
import type { Implemented } from './implement-checks.ts';

/** How an implementation ended: the last agent step's edit, or the gate that stopped it. */
export type ImplementEdit =
  | EditOutcome<'implement-plan', Implemented>
  | Exclude<EditOutcome<'reproduce-bug', unknown>, { status: 'passed' }>;

/** The implementation's edit, and the recipe evidence its pull request shows. */
export interface ImplementResult {
  edit: ImplementEdit;
  evidence: RecipeResult;
}

/** Pure: the edit of the recipe's outcome, with its evidence and the attempts its steps recorded. */
export function implementResult(
  outcome: RecipeOutcome,
  attempts: RecipeResult['attempts'],
  meta: RecipeMeta,
): ImplementResult {
  return { edit: editOf(outcome), evidence: recipeResultOf(outcome, attempts, meta) };
}

/** Pure: the edit a passing recipe's last agent step made, or what stopped a failing one. */
export function editOf(outcome: RecipeOutcome): ImplementEdit {
  const stopped = outcome.status === 'failed' ? outcome.steps.at(-1) : undefined;
  if (stopped && !stopped.output)
    return {
      rounds: [],
      status: 'rejected',
      refused: false,
      detail: `${outcome.recipe} stopped at ${stopped.step}: ${stopped.detail ?? 'failed'}`,
    };
  const last = stopped ?? outcome.steps.findLast((step) => step.output !== undefined);
  if (!last?.output) throw new Error(`the recipe ${outcome.recipe} ran no agent step`);
  return last.output as ImplementEdit;
}
