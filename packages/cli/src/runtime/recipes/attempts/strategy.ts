import type { AgentScope, AttemptResult, EventDraft, Spent } from '@tolva/core';
import type { StepAttempt, StepRun } from '../run.ts';

/** The strategy every step runs with unless its caller chooses another: one attempt. */
export const singleAttempt: StepAttempt = (_step, execute) => execute();

/**
 * Why another attempt expected to cost `next` would exceed a budget, after the step's attempts
 * spent `spent`; undefined while it fits.
 */
export type AttemptBudget = (next: Spent, spent: Spent) => string | undefined;

/** What every strategy of several attempts shares: where it records them, and the budget. */
export interface AttemptOptions {
  scope: AgentScope;
  record(event: EventDraft): void;
  budget?: AttemptBudget | undefined;
}

type AttemptEntry = AttemptResult['attempts'][number];

/** One attempt as `attempt/result` lists it. */
export function attemptEntry(run: StepRun, index: number): AttemptEntry {
  return {
    index,
    agent: run.agent ?? 'none',
    status: run.status === 'passed' ? 'passed' : 'failed',
    ...(run.detail !== undefined && { detail: run.detail }),
  };
}

/** What the next attempt is expected to cost: the most any attempt so far cost. */
export function expectedCost(runs: readonly StepRun[]): Spent {
  const spent = runs.map(spentOf);
  return {
    calls: Math.max(0, ...spent.map((each) => each.calls)),
    costUsd: Math.max(0, ...spent.map((each) => each.costUsd)),
  };
}

/** Why the budget stops another attempt after `runs`, or undefined when it may run. */
export function budgetStop(options: AttemptOptions, runs: readonly StepRun[]): string | undefined {
  return options.budget?.(expectedCost(runs), totalOf(runs));
}

interface Usage {
  costUsd?: number | undefined;
}
interface Edit {
  rounds: { report: { run: { usage: Usage } } }[];
  run?: { usage: Usage };
}

/** What one attempt's agent calls cost, from its edit outcome; nothing for a deterministic step. */
export function spentOf(run: StepRun): Spent {
  const edit = run.output as Edit | undefined;
  if (!edit || !Array.isArray(edit.rounds)) return { calls: 0, costUsd: 0 };
  const usages = [
    ...edit.rounds.map((round) => round.report.run.usage),
    ...(edit.run ? [edit.run.usage] : []),
  ];
  return {
    calls: usages.length,
    costUsd: usages.reduce((sum, usage) => sum + (usage.costUsd ?? 0), 0),
  };
}

/** What the attempts so far spent together. */
export function totalOf(runs: readonly StepRun[]): Spent {
  return runs
    .map(spentOf)
    .reduce(
      (sum, each) => ({ calls: sum.calls + each.calls, costUsd: sum.costUsd + each.costUsd }),
      { calls: 0, costUsd: 0 },
    );
}
