import type { EventReader } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { recipeResultEvent } from '../../../runtime/recipes/evidence/collect.ts';
import { rerunRecipeGates, type GateRerun } from './recipe-gates.ts';
import type { RecipeEvidence } from './report/input.ts';

const tolvaOrigins: readonly string[] = ['build', 'improve'];

export interface RecipePull {
  repo: string;
  number: number;
  origin: string;
}

/**
 * The recipe evidence for `head`: the recorded one when it is for `head`, else the recipe's gates
 * run again on `head` and recorded there, or the recorded one with why they were not.
 */
export async function recipeEvidenceAt(
  ctx: CommandContext,
  pull: RecipePull,
  revisions: { head: string; base: string },
): Promise<RecipeEvidence | undefined> {
  const recorded = recipeEvidenceOf(ctx.events.query, pull);
  if (!recorded || recorded.commit === revisions.head) return recorded;
  const rerun = await rerunRecipeGates(ctx, recorded.result, revisions).catch(
    (error: unknown): GateRerun => ({ skipped: `the gates could not run: ${messageOf(error)}` }),
  );
  if ('skipped' in rerun) return { ...recorded, notRerun: rerun.skipped };
  const at = { pull: pull.number, commit: revisions.head };
  ctx.events.record(recipeResultEvent(pull.repo, at, rerun.result));
  return { result: rerun.result, commit: revisions.head };
}

/**
 * The recipe evidence tolva recorded on the pull request, from the run log: when it opened it, or
 * when Verify last re-ran its gates; undefined for pull requests tolva did not open, or opened
 * without a recorded recipe.
 */
export function recipeEvidenceOf(
  events: EventReader,
  { repo, number, origin }: RecipePull,
): RecipeEvidence | undefined {
  if (!tolvaOrigins.includes(origin)) return undefined;
  const [event] = events({ repo, kind: 'recipe/result', subject: `pull/${number}`, limit: 1 });
  if (event?.kind !== 'recipe/result' || !event.version) return undefined;
  return { result: event.payload, commit: event.version };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
