import type { AgentRun, AgentTask } from '@tolva/plugin';

type Budget = AgentTask['budget'];

/** What a budget leaves after the calls already made under it; undefined once any part is spent. */
export function budgetLeft(budget: Budget, runs: readonly AgentRun[]): Budget | undefined {
  const timeoutMs = left(budget.timeoutMs, sum(runs.map((run) => run.durationMs)));
  const maxCostUsd = left(budget.maxCostUsd, sum(runs.map((run) => run.usage.costUsd ?? 0)));
  if (timeoutMs === 0 || maxCostUsd === 0) return undefined;
  return {
    ...(timeoutMs !== undefined && { timeoutMs }),
    ...(maxCostUsd !== undefined && { maxCostUsd }),
  };
}

function left(limit: number | undefined, spent: number): number | undefined {
  return limit === undefined ? undefined : Math.max(0, limit - spent);
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
