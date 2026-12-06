import type { RecipeStep } from '@tolva/core';
import type { StepAttempt, StepExecute, StepRun } from '../run.ts';
import { attemptResultEvent } from './record.ts';
import { attemptEntry, budgetStop, type AttemptOptions } from './strategy.ts';

export interface ClimbOptions extends AttemptOptions {
  /** How many rounds at most, the first included. */
  rounds: number;
}

interface Climbed {
  runs: StepRun[];
  skipped?: string;
}

/**
 * Hill-climbs: runs the step in rounds, each from the work as the last passing round left it (the
 * caller's `execute` keeps a passing round), and stops at the first round that fails, since its
 * gate found no gain, at the round limit, or when the budget has no room for another round. The
 * last passing round is the step's record; with none, the failing first round is.
 */
export function climb(options: ClimbOptions): StepAttempt {
  return async (step, execute) => {
    const { runs, skipped } = await climbFrom(options, execute, []);
    const kept = runs.findLastIndex((run) => run.status === 'passed');
    const chosen = kept === -1 ? runs.length - 1 : kept;
    options.record(resultEvent(options, step, { runs, ...(skipped && { skipped }) }, chosen));
    return runs[chosen] as StepRun;
  };
}

async function climbFrom(
  options: ClimbOptions,
  execute: StepExecute,
  runs: StepRun[],
): Promise<Climbed> {
  const last = runs.at(-1);
  if (last?.status === 'failed' || runs.length >= options.rounds) return { runs };
  const stop = runs.length > 0 ? budgetStop(options, runs) : undefined;
  if (stop) return { runs, skipped: stop };
  return climbFrom(options, execute, [...runs, await execute({ index: runs.length })]);
}

function resultEvent(options: ClimbOptions, step: RecipeStep, climbed: Climbed, chosen: number) {
  const { runs, skipped } = climbed;
  return attemptResultEvent(options.scope, {
    step: step.id,
    strategy: 'climb',
    attempts: runs.map(attemptEntry),
    chosen,
    ...(skipped && { skipped: { attempts: options.rounds - runs.length, reason: skipped } }),
  });
}
