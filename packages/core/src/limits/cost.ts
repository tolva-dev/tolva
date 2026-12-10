import { meteredCostUsd } from '../usage/billing.ts';
import type { EventQuery } from '../events/query.ts';
import type { RunEvent } from '../events/run-event.ts';
import type { Spent } from './spent.ts';

/** What one work item is expected to spend: agent calls, wall time, and model cost. */
export interface WorkCost {
  agentCalls?: number;
  minutes?: number;
  usd?: number;
}

/** How many recent runs of one kind the estimate looks at. */
export const costSample = 20;

/** The recent events of one repository a cost estimate reads, one query per event kind. */
export function costQueries(repo: string): EventQuery[] {
  return [
    { repo, kind: 'command/run', limit: 500 },
    { repo, kind: 'agent/report', limit: 500 },
  ];
}

/**
 * Pure: the median cost of the recent runs of one kind of work, from the run log: minutes from the
 * `command/run` of its command, calls and cost from the `agent/report` events of its stage summed
 * per run. Undefined while nothing was recorded.
 */
export function estimateCost(
  work: { command: string; stage: string },
  events: readonly RunEvent[],
): WorkCost | undefined {
  const runs = perRun(work.stage, events);
  const cost = {
    ...defined('agentCalls', median(runs.map((run) => run.calls))),
    ...defined('minutes', median(durations(work.command, events).map((ms) => ms / 60_000))),
    ...defined('usd', median(runs.map((run) => run.costUsd))),
  };
  return Object.keys(cost).length === 0 ? undefined : cost;
}

/** The estimate as the daily budgets count it; nothing is counted where nothing was estimated. */
export function costSpent(cost: WorkCost | undefined): Spent {
  return { calls: cost?.agentCalls ?? 0, costUsd: cost?.usd ?? 0 };
}

function durations(command: string, events: readonly RunEvent[]): number[] {
  return events
    .flatMap((event) => (event.kind === 'command/run' ? [event.payload] : []))
    .filter((run) => run.command === command && run.durationMs !== undefined)
    .slice(0, costSample)
    .map((run) => run.durationMs ?? 0);
}

type Report = Extract<RunEvent, { kind: 'agent/report' }>;

function perRun(stage: string, events: readonly RunEvent[]): Spent[] {
  const reports = events.filter(
    (event): event is Report => event.kind === 'agent/report' && event.payload.stage === stage,
  );
  const runs = [...new Set(reports.map((event) => event.run))].slice(0, costSample);
  return runs.map((run) => spentBy(reports.filter((event) => event.run === run)));
}

function spentBy(reports: readonly Report[]): Spent {
  return reports.reduce(
    (total, { payload }) => ({
      calls: total.calls + (payload.usage?.calls ?? 1),
      costUsd: total.costUsd + meteredCostUsd(payload),
    }),
    { calls: 0, costUsd: 0 },
  );
}

function median(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined;
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const value =
    sorted.length % 2 === 1
      ? (sorted[middle] ?? 0)
      : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
  return Math.round(value * 100) / 100;
}

function defined<K extends string>(key: K, value: number | undefined) {
  return value === undefined ? {} : ({ [key]: value } as Record<K, number>);
}
