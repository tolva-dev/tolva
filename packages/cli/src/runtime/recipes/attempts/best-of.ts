import { pickAttempt, type AttemptScore, type RecipeStep } from '@tolva/core';
import type { StepAttempt, StepExecute, StepRun } from '../run.ts';
import { attemptResultEvent } from './record.ts';
import { attemptEntry, budgetStop, type AttemptOptions } from './strategy.ts';

/** What best-of-N compares beyond the gate, measured in the attempt's own worktree. */
export interface AttemptMeasure {
  /** Undefined when the signals could not be measured; never counted as 0. */
  newSignals: number | undefined;
  diffLines: number;
}

export interface BestOfOptions extends AttemptOptions {
  /** How many attempts at most. */
  attempts: number;
  /** Measures a passing attempt, while its worktree is there; a failing one is never measured. */
  measure(run: StepRun, index: number): Promise<AttemptMeasure>;
}

interface Scored {
  run: StepRun;
  score: AttemptScore;
  measured: boolean;
}

/**
 * Runs the step up to `attempts` times, one after another so every attempt counts against the
 * budget before the next starts, and keeps one in code: a passing gate, then the fewest new
 * signals, then the smallest product diff, then the earliest. Passing attempts are measured once
 * all have run, and only when two or more passed, since a lone one is kept anyway. The binding
 * gives each attempt its own worktree, and may give it another agent; the record names the kept.
 */
export function bestOf(options: BestOfOptions): StepAttempt {
  return async (step, execute) => {
    const { runs, skipped } = await attemptAll(options, execute, []);
    const scored = await scoreAll(options, runs);
    const best = pickAttempt(scored.map((each) => each.score)) as AttemptScore;
    options.record(resultEvent(options, step, scored, best.index, skipped));
    return (scored[best.index] as Scored).run;
  };
}

async function attemptAll(
  options: BestOfOptions,
  execute: StepExecute,
  runs: StepRun[],
): Promise<{ runs: StepRun[]; skipped?: string }> {
  if (runs.length >= options.attempts) return { runs };
  const stop = runs.length > 0 ? budgetStop(options, runs) : undefined;
  if (stop) return { runs, skipped: stop };
  return attemptAll(options, execute, [...runs, await execute({ index: runs.length })]);
}

async function scoreAll(options: BestOfOptions, runs: readonly StepRun[]): Promise<Scored[]> {
  const measured = runs.filter((run) => run.status === 'passed').length > 1;
  return runs.reduce<Promise<Scored[]>>(
    async (earlier, run, index) => [
      ...(await earlier),
      await scoreOf(options, run, index, measured),
    ],
    Promise.resolve([]),
  );
}

async function scoreOf(
  options: BestOfOptions,
  run: StepRun,
  index: number,
  measured: boolean,
): Promise<Scored> {
  const passed = run.status === 'passed';
  if (!passed || !measured)
    return { run, score: { index, passed, newSignals: 0, diffLines: 0 }, measured: false };
  const measure = await options.measure(run, index);
  return { run, score: { index, passed: true, ...measure }, measured: true };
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
    attempts: scored.map(({ run, score, measured }) => ({
      ...attemptEntry(run, score.index),
      ...(measured && measuredOf(score)),
    })),
    chosen,
    ...(skipped && { skipped: { attempts: options.attempts - scored.length, reason: skipped } }),
  });
}

function measuredOf({ newSignals, diffLines }: AttemptScore) {
  return { ...(newSignals !== undefined && { newSignals }), diffLines };
}
