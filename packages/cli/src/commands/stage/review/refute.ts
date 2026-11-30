import { buildTask, runTask, type Agent, type AgentReport, type AgentRun } from '@tolva/agents';
import type { ModelFinding } from '@tolva/core';
import { withinDeadline, type TaskBudgets } from '../../../runtime/limits/budget.ts';
import { refutePrompt, type PullContext } from './prompts.ts';

export interface RefuteInput {
  refuter: Agent;
  cwd: string;
  pull: PullContext;
  deadline?: number | undefined;
  budgets?: TaskBudgets | undefined;
}

export type Refutation = (
  { verdict: 'confirmed' | 'refuted'; reason: string } | { verdict: 'unverified' }
) & { runs: AgentRun[]; report?: AgentReport<'refute'> };

/** Asks the refuter to prove a finding wrong; a failed or blocked call leaves it unverified. */
export async function refute(finding: ModelFinding, input: RefuteInput): Promise<Refutation> {
  const outcome = await runTask(input.refuter, refuteTask(finding, input), { cwd: input.cwd });
  if (!outcome.ok) return { verdict: 'unverified', runs: [outcome.run] };
  const { report } = outcome;
  const { status, result, run } = report;
  if (status === 'blocked') return { verdict: 'unverified', runs: [run], report };
  return { verdict: result.verdict, reason: result.reason, runs: [run], report };
}

export function refuteTask(finding: ModelFinding, { pull, deadline, budgets }: RefuteInput) {
  return buildTask('refute', {
    goal: 'Prove the reported finding wrong, or confirm it.',
    instructions: refutePrompt(finding, pull),
    context: { repository: pull.repository ?? '', head: pull.head ?? '' },
    budget: withinDeadline(budgets?.('refute') ?? {}, deadline),
  });
}
