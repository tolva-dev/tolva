import type { AgentRun } from '@tolva/plugin';
import type { AgentName, AgentResult } from './agent.ts';

/** What the runner adds to a report: who answered, in which session, how often, and what it cost. */
export function runOf(agent: AgentName, results: AgentResult[], durationMs: number): AgentRun {
  const model = results.findLast((result) => result.model)?.model;
  const session = results.findLast((result) => result.session)?.session;
  return {
    agent,
    ...(model && { model }),
    ...(session && { session }),
    rounds: results.length,
    durationMs,
    usage: usageOf(results),
  };
}

function usageOf(results: AgentResult[]): AgentRun['usage'] {
  const costs = results.flatMap((result) =>
    result.usage?.costUsd === undefined ? [] : [result.usage.costUsd],
  );
  return {
    inputTokens: sum(results.map((result) => result.usage?.inputTokens ?? 0)),
    outputTokens: sum(results.map((result) => result.usage?.outputTokens ?? 0)),
    ...(costs.length > 0 && { costUsd: sum(costs) }),
  };
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
