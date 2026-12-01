import type { RecipeStep } from '@tolva/core';
import type { StepAttempt, StepExecute, StepRun } from '../run.ts';
import { attemptResultEvent } from './record.ts';
import { attemptEntry, budgetStop, type AttemptOptions } from './strategy.ts';

export interface RetryOptions extends AttemptOptions {
  /** How many attempts at most, the first included. */
  attempts: number;
}

/**
 * Runs the step again while it fails, up to `attempts` times and while the budget has room for
 * another attempt as costly as the costliest so far; the last attempt is the step's record.
 */
export function retry(options: RetryOptions): StepAttempt {
  return async (step, execute) => {
    const { runs, skipped } = await untilPassed(options, execute, []);
    const last = runs.at(-1) as StepRun;
    options.record(resultEvent(options, step, runs, skipped));
    return last;
  };
}

async function untilPassed(
  options: RetryOptions,
  execute: StepExecute,
  runs: StepRun[],
): Promise<{ runs: StepRun[]; skipped?: string }> {
  const last = runs.at(-1);
  if (last?.status === 'passed' || runs.length >= options.attempts) return { runs };
  const stop = runs.length > 0 ? budgetStop(options, runs) : undefined;
  if (stop) return { runs, skipped: stop };
  return untilPassed(options, execute, [...runs, await execute({ index: runs.length })]);
}

function resultEvent(
  options: RetryOptions,
  step: RecipeStep,
  runs: StepRun[],
  skipped: string | undefined,
) {
  return attemptResultEvent(options.scope, {
    step: step.id,
    strategy: 'retry',
    attempts: runs.map(attemptEntry),
    chosen: runs.length - 1,
    ...(skipped && { skipped: { attempts: options.attempts - runs.length, reason: skipped } }),
  });
}
