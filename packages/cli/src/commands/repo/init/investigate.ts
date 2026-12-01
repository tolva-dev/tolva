import { runTask, type Agent, type TaskOutcome } from '@tolva/agents';
import { checkInvestigatedSetup, type CheckedSetup } from '@tolva/core';
import { stoppedReason } from './draft.ts';
import { investigateTask, type InvestigateScope } from './investigate-task.ts';
import type { RuntimeSuggestion } from './runtime-hints.ts';

export interface Investigation {
  /** The kept setup and smoke checks and the dropped ones; empty when nothing was used. */
  found: CheckedSetup;
  /** The runner failed: a timeout, a crash, or a reply that never fit the schema. */
  error?: string;
  /** The agent reported itself blocked or declined, with its summary and blockers. */
  stopped?: string;
  outcome: TaskOutcome<'investigate-setup'>;
}

/** Asks an agent how to set the app up, keeping only commands that are plain local lines. */
export async function investigateSetup(
  agent: Agent,
  cwd: string,
  declared: RuntimeSuggestion,
  scope: InvestigateScope,
): Promise<Investigation> {
  const outcome = await runTask(agent, investigateTask(declared, scope), { cwd });
  if (!outcome.ok) return { found: nothing, error: outcome.reason, outcome };
  const { report } = outcome;
  if (report.status === 'blocked' || report.status === 'declined')
    return { found: nothing, stopped: stoppedReason(report), outcome };
  return { found: checkInvestigatedSetup(report.result), outcome };
}

const nothing: CheckedSetup = { smoke: [], rejected: [] };
