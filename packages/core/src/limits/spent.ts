import type { EventQuery } from '../events/query.ts';
import type { RunEvent } from '../events/run-event.ts';
import type { DailyBudget, DailyBudgets } from './budget.ts';

/** What model calls cost, summed from `agent/report` events. */
export interface Spent {
  calls: number;
  costUsd: number;
}

/** What a kind of work spent in one repository today, and the repository in total. */
export interface SpentToday {
  repository: Spent;
  kind: Spent;
}

/** Enough rows for any day's counters; the store defaults to far fewer. */
export const counterRows = 100_000;

/** Midnight UTC of the day `now` falls in, as an ISO time: the start of every daily window. */
export function dayStart(now: Date): string {
  return `${now.toISOString().slice(0, 10)}T00:00:00.000Z`;
}

/** The `agent/report` events of one repository today. */
export function spentQuery(repo: string, now: Date): EventQuery {
  return { repo, kind: 'agent/report', since: dayStart(now), limit: counterRows };
}

/** What the reports spent, in total and for the kind of work their `stage` names. */
export function spentToday(events: readonly RunEvent[], work: string): SpentToday {
  const reports = events.flatMap((event) => (event.kind === 'agent/report' ? [event.payload] : []));
  return { repository: sum(reports), kind: sum(reports.filter((report) => report.stage === work)) };
}

/** Why today's budget stops more calls, or undefined while some of it remains. */
export function overDailyBudget(spent: SpentToday, budgets: DailyBudgets, work: string) {
  return (
    overBudget(spent.repository, budgets.repository, 'the repository') ??
    overBudget(spent.kind, budgets.kind, work)
  );
}

/** The cost left today, which caps one call's `maxCostUsd`; undefined without a cost budget. */
export function costLeft(spent: SpentToday, budgets: DailyBudgets): number | undefined {
  const left = [
    budgets.repository.costUsd === undefined
      ? []
      : [budgets.repository.costUsd - spent.repository.costUsd],
    budgets.kind.costUsd === undefined ? [] : [budgets.kind.costUsd - spent.kind.costUsd],
  ].flat();
  return left.length === 0 ? undefined : Math.max(0, Math.min(...left));
}

type Report = Extract<RunEvent, { kind: 'agent/report' }>['payload'];

function sum(reports: readonly Report[]): Spent {
  return reports.reduce(
    (total, { usage }) => ({
      calls: total.calls + (usage?.calls ?? 1),
      costUsd: total.costUsd + (usage?.costUsd ?? 0),
    }),
    { calls: 0, costUsd: 0 },
  );
}

function overBudget(spent: Spent, budget: DailyBudget, scope: string): string | undefined {
  if (budget.calls !== undefined && spent.calls >= budget.calls)
    return `daily budget of ${budget.calls} calls for ${scope} spent`;
  if (budget.costUsd !== undefined && spent.costUsd >= budget.costUsd)
    return `daily budget of $${budget.costUsd} for ${scope} spent`;
  return undefined;
}
