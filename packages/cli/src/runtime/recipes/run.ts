import type { EventDraft, RecipeStep, Recipe, StepContext, StepRecord } from '@tolva/core';
import type { BoundAgent } from './agent.ts';
import { assertRunnable, assertBound } from './validate.ts';

/** What a deterministic step may probe; the runner adds the earlier steps. */
export type StepProbes = Omit<StepContext, 'steps'>;

/** Runs one step's execution, or wraps it: attempts (#319) retry or fan out here. */
export type StepAttempt = (step: RecipeStep, execute: () => Promise<StepRun>) => Promise<StepRun>;

export interface RecipeRun {
  /** Each agent step's binding by step id, built from the earlier steps when the step starts. */
  agents: Readonly<
    Record<string, (steps: readonly StepRecord[]) => BoundAgent | Promise<BoundAgent>>
  >;
  /** What deterministic steps probe; required when the recipe has one. */
  probes?: StepProbes;
  /** Records the run log events of every agent call. */
  record(event: EventDraft): void;
  /** Wraps each step that runs; it runs once when omitted. */
  attempt?: StepAttempt;
}

/** A step's record with what it produced: an agent step's edit outcome. */
export interface StepRun extends StepRecord {
  output?: unknown;
}

/** Every step that ran or was skipped, in order; `failed` names the gate that stopped the recipe. */
export type RecipeOutcome = { recipe: string; steps: StepRun[] } & (
  { status: 'passed' } | { status: 'failed'; stoppedAt: string }
);

/**
 * Runs the recipe's steps in order: a step whose `when` does not hold is skipped, a passing step
 * without the evidence it requires fails, and a failing gate stops the recipe.
 */
export async function runRecipe(recipe: Recipe, run: RecipeRun): Promise<RecipeOutcome> {
  assertRunnable(recipe, run);
  const start: RecipeOutcome = { recipe: recipe.id, status: 'passed', steps: [] };
  return recipe.steps.reduce<Promise<RecipeOutcome>>(async (earlier, step) => {
    const outcome = await earlier;
    if (outcome.status === 'failed') return outcome;
    const record = await runStep(step, outcome.steps, run);
    const steps = [...outcome.steps, record];
    const stops = record.status === 'failed' && step.gate !== false;
    return stops
      ? { ...outcome, steps, status: 'failed', stoppedAt: step.id }
      : { ...outcome, steps };
  }, Promise.resolve(start));
}

async function runStep(step: RecipeStep, steps: StepRun[], run: RecipeRun): Promise<StepRun> {
  if (!holds(step, steps)) return { step: step.id, status: 'skipped', evidence: [] };
  const execute = async () => withEvidence(step, await executeStep(step, steps, run));
  return (run.attempt ?? once)(step, execute);
}

async function executeStep(step: RecipeStep, steps: StepRun[], run: RecipeRun): Promise<StepRun> {
  if (step.type === 'deterministic') {
    const result = await step.run({ ...(run.probes as StepProbes), steps });
    return { step: step.id, ...result, evidence: result.evidence ?? [] };
  }
  const bound = await (run.agents[step.id] as RecipeRun['agents'][string])(steps);
  assertBound(step, bound);
  return { step: step.id, ...(await bound.run(run.record)) };
}

function holds(step: RecipeStep, steps: readonly StepRecord[]): boolean {
  return (step.when ?? []).every((condition) => {
    const earlier = steps.find((record) => record.step === condition.step);
    return earlier !== undefined && condition.status.includes(earlier.status);
  });
}

function withEvidence(step: RecipeStep, record: StepRun): StepRun {
  const required = step.evidence;
  if (record.status !== 'passed' || !required) return record;
  if (record.evidence.some((evidence) => evidence.kind === required.kind)) return record;
  return {
    ...record,
    status: 'failed',
    detail: `no ${required.kind} evidence: ${required.summary}`,
  };
}

function once(_step: RecipeStep, execute: () => Promise<StepRun>): Promise<StepRun> {
  return execute();
}
