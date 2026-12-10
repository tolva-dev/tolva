import type { AgentRun } from '@tolva/plugin';
import type { AgentName, AgentResult } from './agent.ts';

/** What the runner adds to a report: who answered, in which session, how often, what it cost, and how it was billed. */
export function runOf(agent: AgentName, results: AgentResult[], durationMs: number): AgentRun {
  const model = results.findLast((result) => result.model)?.model;
  const session = results.findLast((result) => result.session)?.session;
  const billing = results.findLast((result) => result.billing)?.billing;
  return {
    agent,
    ...(model && { model }),
    ...(session && { session }),
    rounds: results.length,
    durationMs,
    usage: usageOf(results),
    ...(billing && { billing }),
  };
}

function usageOf(results: AgentResult[]): AgentRun['usage'] {
  const usages = results.flatMap((result) => (result.usage ? [result.usage] : []));
  const optional = (key: 'cacheReadTokens' | 'cacheWriteTokens' | 'costUsd') => {
    const values = usages.flatMap((usage) => (usage[key] === undefined ? [] : [usage[key]]));
    return values.length > 0 ? { [key]: sum(values) } : {};
  };
  return {
    inputTokens: sum(usages.map((usage) => usage.inputTokens)),
    outputTokens: sum(usages.map((usage) => usage.outputTokens)),
    ...optional('cacheReadTokens'),
    ...optional('cacheWriteTokens'),
    ...optional('costUsd'),
  };
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
