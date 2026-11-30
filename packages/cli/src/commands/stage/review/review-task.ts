import { buildTask, stopReason, type AgentReport } from '@tolva/agents';
import type { ModelFinding } from '@tolva/core';
import { withinDeadline, type TaskBudgets } from '../../../runtime/limits/budget.ts';
import { reviewPrompt, type PullContext } from './prompts.ts';

export type ReviewKind = 'review' | 'dependency-review';
type ReviewFinding = AgentReport<ReviewKind>['result']['findings'][number];

export interface ReviewTaskInput {
  pull: PullContext;
  /** When the whole review, refutations included, must be done. */
  deadline?: number | undefined;
  /** Each call's budget from the config; the deadline alone without it. */
  budgets?: TaskBudgets | undefined;
  /** `dependency-review` for bot updates; a code review otherwise. */
  kind?: ReviewKind | undefined;
  /** Replaces the code review prompt, as the dependency review does. */
  prompt?: string | undefined;
}

const goals: Record<ReviewKind, string> = {
  review:
    'Review the pull request as an independent reviewer; report only defects you can justify.',
  'dependency-review':
    'Judge the dependency update and whether it affects how this repository uses it.',
};

export function reviewTask(input: ReviewTaskInput) {
  const { pull, deadline, budgets, kind = 'review', prompt } = input;
  return buildTask(kind, {
    goal: goals[kind],
    instructions: prompt ?? reviewPrompt(pull),
    context: { repository: pull.repository ?? '', head: pull.head ?? '' },
    budget: withinDeadline(budgets?.(kind) ?? {}, deadline),
  });
}

/** A finding from a report, its null fields left out. */
export function modelFinding(finding: ReviewFinding): ModelFinding {
  const { line, reproduction, suggestion, ...rest } = finding;
  return {
    ...rest,
    ...(line !== null && { line }),
    ...(reproduction !== null && { reproduction }),
    ...(suggestion !== null && { suggestion }),
  };
}

/** Why a reviewer that stopped gave no review: its status, summary, and blockers. */
export function stoppedReason(report: AgentReport): string {
  const what = report.status === 'declined' ? 'declined the review' : 'is blocked';
  return `the reviewer ${what}: ${stopReason(report)}`;
}
