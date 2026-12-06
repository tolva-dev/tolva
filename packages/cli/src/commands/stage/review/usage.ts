import type { AgentRun } from '@tolva/agents';
import type { ReviewUsage } from '@tolva/core';

/** Usage of the agent calls a review made, each run counted by its rounds. */
export function usageOf(runs: AgentRun[]): ReviewUsage {
  return sumUsage(
    runs.map(({ rounds, usage }) => ({
      calls: rounds,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cacheReadTokens: usage.cacheReadTokens ?? 0,
      cacheWriteTokens: usage.cacheWriteTokens ?? 0,
      costUsd: usage.costUsd ?? 0,
    })),
  );
}

export function sumUsage(usages: readonly ReviewUsage[]): ReviewUsage {
  return usages.reduce(add, { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 });
}

function add(total: ReviewUsage, usage: ReviewUsage): ReviewUsage {
  const cacheRead = (total.cacheReadTokens ?? 0) + (usage.cacheReadTokens ?? 0);
  const cacheWrite = (total.cacheWriteTokens ?? 0) + (usage.cacheWriteTokens ?? 0);
  return {
    calls: total.calls + usage.calls,
    inputTokens: total.inputTokens + usage.inputTokens,
    outputTokens: total.outputTokens + usage.outputTokens,
    ...(cacheRead > 0 && { cacheReadTokens: cacheRead }),
    ...(cacheWrite > 0 && { cacheWriteTokens: cacheWrite }),
    costUsd: total.costUsd + usage.costUsd,
  };
}
