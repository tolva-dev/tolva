import {
  buildTask,
  callOf,
  runTask,
  type Agent,
  type AgentReport,
  type AgentRun,
} from '@tolva/agents';
import { renderReport, type AgentCall, type ModelFinding } from '@tolva/core';
import { withinDeadline, type TaskBudgets } from '../../../runtime/limits/budget.ts';
import { findingAttachments, refutePrompt, type PullContext } from './prompts.ts';

export interface RefuteInput {
  refuter: Agent;
  cwd: string;
  pull: PullContext;
  deadline?: number | undefined;
  budgets?: TaskBudgets | undefined;
}

export type Refutation = (
  { verdict: 'confirmed' | 'refuted'; reason: string } | { verdict: 'unverified' }
) & { runs: AgentRun[]; calls: AgentCall[]; report?: AgentReport<'refute'> };

/**
 * Asks the refuter to prove a finding wrong; a failed or blocked call leaves it unverified. The
 * reason is rendered for people; the report stays as it came, for the run log.
 */
export async function refute(finding: ModelFinding, input: RefuteInput): Promise<Refutation> {
  const outcome = await runTask(input.refuter, refuteTask(finding, input), { cwd: input.cwd });
  const calls = [callOf(outcome)];
  if (!outcome.ok) return { verdict: 'unverified', runs: [outcome.run], calls };
  const { report } = outcome;
  const { status, result, run } = renderReport(report);
  if (status === 'blocked') return { verdict: 'unverified', runs: [run], calls, report };
  return { verdict: result.verdict, reason: result.reason, runs: [run], calls, report };
}

export function refuteTask(finding: ModelFinding, { pull, deadline, budgets }: RefuteInput) {
  return buildTask('refute', {
    goal: 'Prove the reported finding wrong, or confirm it.',
    instructions: refutePrompt(),
    context: {
      repository: pull.repository ?? '',
      head: pull.head ?? '',
      attachments: findingAttachments(finding, pull),
    },
    budget: withinDeadline(budgets?.('refute') ?? {}, deadline),
  });
}
