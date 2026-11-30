import type { AgentRun } from '@tolva/agents';
import type { ReviewUsage } from '@tolva/core';

/** Usage of the agent calls a review made, each run counted by its rounds. */
export function usageOf(runs: AgentRun[]): ReviewUsage {
  return runs.reduce(
    (total, { rounds, usage }) => ({
      calls: total.calls + rounds,
      inputTokens: total.inputTokens + usage.inputTokens,
      outputTokens: total.outputTokens + usage.outputTokens,
      costUsd: total.costUsd + (usage.costUsd ?? 0),
    }),
    { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 },
  );
}
