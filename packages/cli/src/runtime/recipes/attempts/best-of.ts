import { pickAttempt, type AttemptScore, type RecipeStep } from '@tolva/core';
import type { StepAttempt, StepExecute, StepRun } from '../run.ts';
import { attemptResultEvent } from './record.ts';
import { attemptEntry, budgetStop, type AttemptOptions } from './strategy.ts';

/** What best-of-N compares beyond the gate, measured in the attempt's own worktree. */
export interface AttemptMeasure {
  newSignals: number;
  diffLines: number;
}

export interface BestOfOptions extends AttemptOptions {
  /** How many attempts at most. */
  attempts: number;
  /** Measures a passing attempt; a failing one is never measured. */
  measure(run: StepRun, index: number): Promise<AttemptMeasure>;
}

interface Scored {
  run: StepRun;
  score: AttemptScore;
}

/**
 * Runs the step up to `attempts` times, one after another so every attempt counts against the
 * budget before the next starts, and keeps one in code: a passing gate, then the fewest new
 * signals, then the smallest product diff, then the earliest. The binding gives each attempt its
 * own worktree, and may give it another agent; the record names the attempt kept.
 */
export function bestOf(options: BestOfOptions): StepAttempt {
  return async (step, execute) => {
    const { scored, skipped } = await attemptAll(options, execute, []);
    const best = pickAttempt(scored.map((each) => each.score)) as AttemptScore;
    options.record(resultEvent(options, step, scored, best.index, skipped));
    return (scored[best.index] as Scored).run;
  };
}

async function attemptAll(
  options: BestOfOptions,
  execute: StepExecute,
  scored: Scored[],
): Promise<{ scored: Scored[]; skipped?: string }> {
  if (scored.length >= options.attempts) return { scored };
  const runs = scored.map((each) => each.run);
  const stop = runs.length > 0 ? budgetStop(options, runs) : undefined;
  if (stop) return { scored, skipped: stop };
  const index = scored.length;
  const run = await execute({ index });
  return attemptAll(options, execute, [...scored, await scoreOf(options, run, index)]);
}

async function scoreOf(options: BestOfOptions, run: StepRun, index: number): Promise<Scored> {
  if (run.status !== 'passed')
    return { run, score: { index, passed: false, newSignals: 0, diffLines: 0 } };
  const measure = await options.measure(run, index);
  return { run, score: { index, passed: true, ...measure } };
}

function resultEvent(
  options: BestOfOptions,
  step: RecipeStep,
  scored: Scored[],
  chosen: number,
  skipped: string | undefined,
) {
  return attemptResultEvent(options.scope, {
    step: step.id,
    strategy: 'best-of',
    attempts: scored.map(({ run, score }) => ({
      ...attemptEntry(run, score.index),
      ...(score.passed && { newSignals: score.newSignals, diffLines: score.diffLines }),
    })),
    chosen,
    ...(skipped && { skipped: { attempts: options.attempts - scored.length, reason: skipped } }),
  });
}
