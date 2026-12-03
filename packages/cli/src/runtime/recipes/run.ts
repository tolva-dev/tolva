import type { EventDraft, RecipeStep, Recipe, StepContext, StepRecord } from '@tolva/core';
import type { BoundAgent } from './agent.ts';
import { stampAttempt } from './attempts/record.ts';
import { assertRunnable, assertBound } from './validate.ts';

/** What a deterministic step may probe; the runner adds the earlier steps. */
export type StepProbes = Omit<StepContext, 'steps'>;

/** Which try of a step an execution is; a single attempt has none and records no index. */
export interface Attempt {
  index: number;
}

/** One execution of a step: as the single attempt, or as the attempt it names. */
export type StepExecute = (attempt?: Attempt) => Promise<StepRun>;

/** Runs one step's execution, or wraps it: an attempt strategy retries or fans out here. */
export type StepAttempt = (step: RecipeStep, execute: StepExecute) => Promise<StepRun>;

export interface RecipeRun {
  /**
   * Each agent step's binding by step id, built from the earlier steps when each attempt starts;
   * an attempt strategy names the attempt, so it may get its own worktree or agent.
   */
  agents: Readonly<
    Record<
      string,
      (steps: readonly StepRecord[], attempt?: Attempt) => BoundAgent | Promise<BoundAgent>
    >
  >;
  /** What deterministic steps probe; required when the recipe has one. */
  probes?: StepProbes;
  /** Records the run log events of every agent call. */
  record(event: EventDraft): void;
  /** Wraps each step that runs; it runs once when omitted. */
  attempt?: StepAttempt;
}

/** A step's record with what it produced: an agent step's agent and edit outcome. */
export interface StepRun extends StepRecord {
  output?: unknown;
  agent?: string;
  /** The attempt this record is, when a strategy ran several. */
  attempt?: number;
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
  const execute: StepExecute = async (attempt) =>
    withEvidence(step, await executeStep(step, steps, run, attempt));
  return (run.attempt ?? once)(step, execute);
}

async function executeStep(
  step: RecipeStep,
  steps: StepRun[],
  run: RecipeRun,
  attempt: Attempt | undefined,
): Promise<StepRun> {
  if (step.type === 'deterministic') {
    const result = await step.run({ ...(run.probes as StepProbes), steps });
    return { step: step.id, ...result, evidence: result.evidence ?? [] };
  }
  const bound = await (run.agents[step.id] as RecipeRun['agents'][string])(steps, attempt);
  assertBound(step, bound);
  const record = attempt ? stampAttempt(run.record, attempt.index) : run.record;
  const index = attempt ? { attempt: attempt.index } : {};
  return { step: step.id, agent: bound.agent, ...index, ...(await bound.run(record)) };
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

function once(_step: RecipeStep, execute: StepExecute): Promise<StepRun> {
  return execute();
}
