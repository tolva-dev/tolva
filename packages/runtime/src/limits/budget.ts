import type { AgentKind, AgentTask } from '@tolva/agents';
import {
  callBudgetOf,
  costLeft,
  dailyBudgetsOf,
  lowered,
  overDailyBudget,
  spentQuery,
  spentToday,
  type BudgetConfig,
  type Spent,
} from '@tolva/core';
import type { CommandContext } from '../cli/command.ts';
import type { Config } from '../config/config.ts';

export type BudgetContext = Pick<CommandContext, 'config' | 'events'>;

/** The repository and the kind of work a call counts against, as its `agent/report` names it. */
export interface BudgetScope {
  repo: string;
  work: string;
}

/**
 * The budget for one model call of a kind, for `buildTask`: the owner's `agents.budget`, lowered
 * by the repository's, and with a scope, its cost capped by what the day's budgets have left.
 */
export function taskBudget(
  ctx: BudgetContext,
  kind: AgentKind,
  scope?: BudgetScope,
  now: Date = new Date(),
): AgentTask['budget'] {
  const call = callBudgetOf(kind, ownerBudget(ctx.config), repoBudget(ctx.config));
  if (!scope) return call;
  const left = costLeft(spentOf(ctx, scope, now), dailyBudgets(ctx.config, scope.work));
  const maxCostUsd = lowered(call.maxCostUsd, left);
  return { ...call, ...(maxCostUsd !== undefined && { maxCostUsd }) };
}

/** The budget of each kind of call one piece of work makes, as `taskBudget` gives it. */
export type TaskBudgets = (kind: AgentKind) => AgentTask['budget'];

export function taskBudgets(ctx: BudgetContext, scope?: BudgetScope): TaskBudgets {
  const now = new Date();
  return (kind) => taskBudget(ctx, kind, scope, now);
}

/** The budget with its time cut to what is left before a deadline shared by several calls. */
export function withinDeadline(
  budget: AgentTask['budget'],
  deadline: number | undefined,
  now: number = Date.now(),
): AgentTask['budget'] {
  if (deadline === undefined) return budget;
  return { ...budget, timeoutMs: lowered(budget.timeoutMs, Math.max(1, deadline - now)) };
}

/** Why today's budgets stop another call for this work, or undefined while some remains. */
export function dailyBudgetLimit(
  ctx: BudgetContext,
  scope: BudgetScope,
  now: Date = new Date(),
): string | undefined {
  const budgets = dailyBudgets(ctx.config, scope.work);
  return overDailyBudget(spentOf(ctx, scope, now), budgets, scope.work);
}

export function dailyBudgets(config: Config, work: string) {
  return dailyBudgetsOf(work, ownerBudget(config), repoBudget(config));
}

function spentOf(ctx: BudgetContext, { repo, work }: BudgetScope, now: Date) {
  return spentToday(ctx.events.query(spentQuery(repo, now)), work);
}

function ownerBudget(config: Config): BudgetConfig | undefined {
  return config.owner?.agents?.budget;
}

/** The repository's budget, with the deprecated `review.budgetMinutes` as a review timeout. */
function repoBudget(config: Config): BudgetConfig | undefined {
  const budget = config.repo?.agents?.budget;
  const minutes = config.repo?.review?.budgetMinutes;
  if (minutes === undefined) return budget;
  const review = budget?.kinds?.review;
  const timeoutMs = lowered(review?.timeoutMs, minutes * 60_000);
  return { ...budget, kinds: { ...budget?.kinds, review: { ...review, timeoutMs } } };
}

/**
 * Why another attempt of a task, expected to cost `cost`, would take this work past today's
 * budgets, or undefined while it fits; every attempt already ran is counted from the run log.
 */
export function attemptBudget(
  ctx: BudgetContext,
  scope: BudgetScope,
  clock: () => Date = () => new Date(),
) {
  return (cost: Spent): string | undefined => {
    const budgets = dailyBudgets(ctx.config, scope.work);
    return overDailyBudget(spentOf(ctx, scope, clock()), budgets, scope.work, cost);
  };
}
