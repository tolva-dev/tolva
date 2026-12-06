import type { RunEvent } from '../events/run-event.ts';
import { counterRows } from '../limits/spent.ts';
import type { EventQuery } from '../events/query.ts';
import { reportBilling, type ReportBilling } from './billing.ts';

/** One subscription window as tolva last saw it, and what tolva used of it. */
export interface RateLimitWindow {
  agent: string;
  plan?: string | undefined;
  /** `session`, `weekly`, or another window the agent names. */
  name: string;
  usedPercent: number;
  resetsAt?: string | undefined;
  /** When the agent last reported it. */
  observedAt: string;
  /** False once the window has reset since; its utilization then no longer holds. */
  current: boolean;
  /**
   * tolva's calls and tokens in the window, and how far utilization rose from tolva's first
   * report in it to its last (other use of the plan in between counts too).
   */
  tolva: { calls: number; inputTokens: number; outputTokens: number; risePercent: number };
}

type Report = Extract<RunEvent, { kind: 'agent/report' }>;
type Window = NonNullable<ReportBilling['windows']>[number];
interface Snapshot {
  report: Report;
  billing: ReportBilling;
  window: Window;
}

/** The `agent/report` events a week's windows and tolva's share of them are read from. */
export function rateLimitQuery(now: Date): EventQuery {
  const since = new Date(now.getTime() - 8 * 86_400_000).toISOString();
  return { kind: 'agent/report', since, limit: counterRows };
}

/** Pure: the latest snapshot of each agent's windows, oldest name first, with tolva's share. */
export function rateLimitWindows(events: readonly RunEvent[], now: Date): RateLimitWindow[] {
  const snapshots = events
    .flatMap(snapshotsOf)
    .toSorted((a, b) => a.report.at.localeCompare(b.report.at));
  const keys = [...new Set(snapshots.map(keyOf))];
  return keys.map((key) =>
    windowOf(
      snapshots.filter((each) => keyOf(each) === key),
      now,
    ),
  );
}

function snapshotsOf(event: RunEvent): Snapshot[] {
  if (event.kind !== 'agent/report') return [];
  const billing = reportBilling(event.payload);
  if (billing?.mode !== 'subscription') return [];
  return (billing.windows ?? []).map((window) => ({ report: event, billing, window }));
}

const keyOf = ({ report, window }: Snapshot) => `${report.payload.agent} ${window.name}`;

function windowOf(snapshots: Snapshot[], now: Date): RateLimitWindow {
  const latest = snapshots.at(-1) as Snapshot;
  const { window, billing, report } = latest;
  const inWindow = snapshots.filter((each) => each.window.resetsAt === window.resetsAt);
  return {
    ...{ agent: report.payload.agent, name: window.name, usedPercent: window.usedPercent },
    ...(billing.plan !== undefined && { plan: billing.plan }),
    ...(window.resetsAt !== undefined && { resetsAt: window.resetsAt }),
    observedAt: report.at,
    current: endOf(latest) > now.getTime(),
    tolva: shareOf(inWindow, window.usedPercent),
  };
}

/** When the window resets: as reported, else its length after the snapshot (five hours when unknown). */
function endOf({ window, report }: Snapshot): number {
  if (window.resetsAt !== undefined) return Date.parse(window.resetsAt);
  return Date.parse(report.at) + (window.windowMinutes ?? 300) * 60_000;
}

function shareOf(snapshots: Snapshot[], usedPercent: number): RateLimitWindow['tolva'] {
  const usages = snapshots.map((each) => each.report.payload.usage);
  const first = snapshots[0]?.window.usedPercent ?? usedPercent;
  return {
    calls: usages.reduce((sum, usage) => sum + (usage?.calls ?? 1), 0),
    inputTokens: usages.reduce((sum, usage) => sum + (usage?.inputTokens ?? 0), 0),
    outputTokens: usages.reduce((sum, usage) => sum + (usage?.outputTokens ?? 0), 0),
    risePercent: Math.max(0, Math.round((usedPercent - first) * 10) / 10),
  };
}
