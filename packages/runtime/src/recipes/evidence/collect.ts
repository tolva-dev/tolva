import type { AttemptResult, EventDraft, RecipeResult } from '@tolva/core';
import type { RecipeOutcome, StepRun } from '../run.ts';

type Attempts = RecipeResult['attempts'];

/**
 * What a recipe result says beyond the outcome: who ran it, its test command, where calls are, and
 * the benchmarks a perf recipe measured.
 */
export type RecipeMeta = Pick<RecipeResult, 'stage' | 'workType' | 'test' | 'calls' | 'bench'>;

/** A recorder that passes every event on and keeps the `attempt/result`s for the evidence. */
export interface AttemptCollector {
  record(event: EventDraft): void;
  attempts(): Attempts;
}

export function collectAttempts(record: (event: EventDraft) => void): AttemptCollector {
  const kept: Attempts = [];
  return {
    record: (event) => {
      if (event.kind === 'attempt/result') kept.push(withoutStage(event.payload));
      record(event);
    },
    attempts: () => [...kept],
  };
}

/** Pure: the recipe's evidence from its outcome and the attempts its steps recorded. */
export function recipeResultOf(
  outcome: RecipeOutcome,
  attempts: Attempts,
  meta: RecipeMeta,
): RecipeResult {
  return { ...definedOf(meta), recipe: outcome.recipe, steps: outcome.steps.map(stepOf), attempts };
}

/** The `recipe/result` of the pull request tolva opened, at the commit it opened. */
export function recipeResultEvent(
  repo: string,
  opened: { pull: number; commit: string },
  result: RecipeResult,
): EventDraft {
  const subject = { kind: 'pull' as const, number: opened.pull };
  return recipeResultOn(repo, { subject, version: opened.commit }, result);
}

/**
 * The `recipe/result` of a run that opened no pull request, on the work's own subject (the planned
 * issue, or the repository for Improve) at the commit the recipe started from.
 */
export function recipeResultOn(
  repo: string,
  { subject, version }: Pick<EventDraft, 'subject' | 'version'>,
  result: RecipeResult,
): EventDraft {
  return { repo, subject, version, kind: 'recipe/result', payload: result };
}

function stepOf({ step, status, detail, agent, attempt, evidence }: StepRun) {
  const shown = evidence.map(({ kind, detail, paths }) => ({ kind, detail, paths: [...paths] }));
  return { ...definedOf({ detail, agent, attempt }), step, status, evidence: shown };
}

function withoutStage(payload: AttemptResult): Attempts[number] {
  const { step, strategy, attempts, chosen, skipped } = payload;
  return definedOf({ step, strategy, attempts, chosen, skipped });
}

function definedOf<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, each]) => each !== undefined)) as T;
}
