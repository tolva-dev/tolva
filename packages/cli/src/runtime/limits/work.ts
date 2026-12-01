import { lowered, type Spent } from '@tolva/core';
import type { AgentTask } from '@tolva/agents';
import { attemptBudget, type BudgetContext, type BudgetScope } from './budget.ts';

/** What one work may spend over all its calls and attempts (`recipes.<workType>.budget`). */
export interface WorkLimit {
  calls?: number | undefined;
  costUsd?: number | undefined;
}

/** Pure: why `next` more on top of `spent` would take one work past its limit, or undefined. */
export function overWorkBudget(limit: WorkLimit, spent: Spent, next: Spent): string | undefined {
  const calls = spent.calls + next.calls;
  const costUsd = spent.costUsd + next.costUsd;
  if (limit.calls !== undefined && calls > limit.calls)
    return `another attempt would make ${calls} calls, over the work's budget of ${limit.calls}`;
  if (limit.costUsd !== undefined && costUsd > limit.costUsd)
    return `another attempt would cost $${costUsd.toFixed(2)}, over the work's budget of $${limit.costUsd}`;
  return undefined;
}

/** The budget attempts ask before each one after the first: today's budgets, then the work's. */
export function workAttemptBudget(ctx: BudgetContext, scope: BudgetScope, limit: WorkLimit) {
  const daily = attemptBudget(ctx, scope);
  return (next: Spent, spent: Spent): string | undefined =>
    daily(next) ?? overWorkBudget(limit, spent, next);
}

/** The call budget with its cost capped by the work's, so no single attempt exceeds it. */
export function withinWork(budget: AgentTask['budget'], limit: WorkLimit): AgentTask['budget'] {
  const maxCostUsd = lowered(budget.maxCostUsd, limit.costUsd);
  return { ...budget, ...(maxCostUsd !== undefined && { maxCostUsd }) };
}
