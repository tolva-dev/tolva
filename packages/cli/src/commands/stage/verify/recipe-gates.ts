import { testFiles, type RecipeResult } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { withWorktree } from '../../../runtime/git/worktree.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import { recipeResultOf } from '../../../runtime/recipes/evidence/collect.ts';
import { worktreeProbes } from '../../../runtime/recipes/probes.ts';
import { rerunGates, rerunProblem } from '../../../runtime/recipes/rerun.ts';
import { trustReason } from './runtime/options.ts';

/** How long all the test runs of one re-run may take together. */
export const gateBudgetSeconds = 600;

/** The stage a re-run records its `recipe/result` under. */
export const rerunStage = 'verify';

export type GateRerun = { result: RecipeResult } | { skipped: string };

/**
 * The recipe's deterministic gates run again on `head`, against `base`, with its agent steps as
 * `recorded` has them: never under `--ci`, and on this machine only with the owner's local opt-in.
 */
export async function rerunRecipeGates(
  ctx: CommandContext,
  recorded: RecipeResult,
  revisions: { head: string; base: string },
): Promise<GateRerun> {
  const reason = ctx.values.ci === true ? 'gates are not re-run under `--ci`' : trustReason(ctx);
  if (reason) return { skipped: reason };
  const test = ctx.config.repo?.revise?.test;
  if (!test) return { skipped: 'no `revise.test` is configured' };
  const registry = await loadRegistry(ctx);
  const recipe = registry.recipes.find((entry) => entry.id === recorded.recipe);
  if (!recipe) return { skipped: `the recipe ${recorded.recipe} is not registered` };
  const problem = rerunProblem(recipe, recorded);
  if (problem) return { skipped: problem };
  const deadline = Date.now() + gateBudgetSeconds * 1000;
  const setup = { base: revisions.base, test, isTest: testFiles(registry.ecosystems), deadline };
  const outcome = await withWorktree(ctx.cwd, revisions.head, (tree) =>
    rerunGates(recipe, recorded, worktreeProbes(tree, setup)),
  );
  const { workType, calls } = recorded;
  const meta = { stage: rerunStage, ...(workType && { workType }), test, calls };
  return { result: recipeResultOf(outcome, recorded.attempts, meta) };
}
