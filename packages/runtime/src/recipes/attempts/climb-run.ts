import type { RecipeStep } from '@tolva/core';
import type { StepExecute, StepRun } from '../run.ts';
import { climb } from './climb.ts';
import type { EditAttemptRun } from './edit-run.ts';
import { attemptTrees, type AttemptTrees } from './worktrees.ts';

/** The worktrees of the step's attempt running now, where its binding works. */
export interface HeldTrees {
  trees?: AttemptTrees | undefined;
}

/**
 * Climbs the step: each round works in a fresh worktree of the work so far, and a passing round
 * becomes the work's before the next one starts, so rounds build on each other.
 */
export function climbIn(
  step: RecipeStep,
  execute: StepExecute,
  held: HeldTrees,
  run: EditAttemptRun,
  rounds: number,
): Promise<StepRun> {
  const round: StepExecute = async (each) => {
    const trees = await attemptTrees(run.path, run.base);
    held.trees = trees;
    try {
      const result = await execute(each);
      if (result.status === 'passed') await trees.adopt(each?.index ?? 0);
      return result;
    } finally {
      await trees.dispose();
      held.trees = undefined;
    }
  };
  const budget = (next: { calls: number; costUsd: number }) => run.work.stop(next);
  return climb({ ...run, budget, rounds })(step, round);
}
