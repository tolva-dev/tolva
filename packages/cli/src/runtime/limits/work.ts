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

/** What one work spent so far, over all its steps and attempts, against its limit. */
export interface WorkSpend {
  add(spent: Spent): void;
  spent(): Spent;
  /** What is left of the limit; unlimited parts stay undefined. */
  left(): WorkLimit;
  /** Why another attempt expected to cost `next` would exceed today's or the work's budget. */
  stop(next: Spent): string | undefined;
  /** Why the work's own budget is used up, so no further step may call a model. */
  exhausted(): string | undefined;
}

export function workSpend(ctx: BudgetContext, scope: BudgetScope, limit: WorkLimit): WorkSpend {
  const daily = attemptBudget(ctx, scope);
  let spent: Spent = { calls: 0, costUsd: 0 };
  return {
    add: (more) => {
      spent = { calls: spent.calls + more.calls, costUsd: spent.costUsd + more.costUsd };
    },
    spent: () => spent,
    left: () => leftOf(limit, spent),
    stop: (next) => daily(next) ?? overWorkBudget(limit, spent, next),
    exhausted: () => exhaustedOf(limit, spent),
  };
}

function exhaustedOf(limit: WorkLimit, spent: Spent): string | undefined {
  if (limit.calls !== undefined && spent.calls >= limit.calls)
    return `the work's budget of ${limit.calls} calls is spent`;
  if (limit.costUsd !== undefined && spent.costUsd >= limit.costUsd)
    return `the work's budget of $${limit.costUsd} is spent`;
  return undefined;
}

function leftOf(limit: WorkLimit, spent: Spent): WorkLimit {
  return {
    ...(limit.calls !== undefined && { calls: Math.max(0, limit.calls - spent.calls) }),
    ...(limit.costUsd !== undefined && { costUsd: Math.max(0, limit.costUsd - spent.costUsd) }),
  };
}

/** The call budget with its cost capped by the work's, so no single attempt exceeds it. */
export function withinWork(budget: AgentTask['budget'], limit: WorkLimit): AgentTask['budget'] {
  const maxCostUsd = lowered(budget.maxCostUsd, limit.costUsd);
  return { ...budget, ...(maxCostUsd !== undefined && { maxCostUsd }) };
}
