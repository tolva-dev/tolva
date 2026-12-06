import { meteredCostUsd } from '../usage/billing.ts';
import type { EventQuery } from '../events/query.ts';
import type { RunEvent } from '../events/run-event.ts';
import type { DailyBudget, DailyBudgets } from './budget.ts';

/** What model calls cost, summed from `agent/report` events; USD counts metered calls only. */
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

/** The `agent/report` events of every repository today, for the machine-wide budget. */
export function machineSpentQuery(now: Date): EventQuery {
  return { kind: 'agent/report', since: dayStart(now), limit: counterRows };
}

/** What every report spent, whatever its repository and stage. */
export function spentByAll(events: readonly RunEvent[]): Spent {
  return sum(events.flatMap((event) => (event.kind === 'agent/report' ? [event.payload] : [])));
}

/**
 * Why today's budget stops more calls, or undefined while some of it remains. With a `cost`
 * estimate, an item whose estimate does not fit in what remains is stopped as well.
 */
export function overDailyBudget(
  spent: SpentToday,
  budgets: DailyBudgets,
  work: string,
  cost?: Spent,
) {
  return (
    overBudget(spent.repository, budgets.repository, 'the repository', cost) ??
    overBudget(spent.kind, budgets.kind, work, cost)
  );
}

/** The scope whose daily or monthly budget a limit reason says is spent (`the machine`), or undefined. */
export function spentScope(reason: string): string | undefined {
  return /^(?:daily|monthly) budget of \S+(?: calls)? for (.+) spent$/.exec(reason)?.[1];
}

/** Why the owner's machine-wide daily budget stops more calls, counted like the others. */
export function overMachineBudget(spent: Spent, budget: DailyBudget, cost?: Spent) {
  return overBudget(spent, budget, 'the machine', cost);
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
    (total, report) => ({
      calls: total.calls + (report.usage?.calls ?? 1),
      costUsd: total.costUsd + meteredCostUsd(report),
    }),
    { calls: 0, costUsd: 0 },
  );
}

/** Why the budget of one window stops more calls, or undefined while some of it remains. */
export function overBudget(
  spent: Spent,
  budget: DailyBudget,
  scope: string,
  cost: Spent = { calls: 0, costUsd: 0 },
  window: 'daily' | 'monthly' = 'daily',
): string | undefined {
  if (budget.calls !== undefined && spent.calls >= budget.calls)
    return `${window} budget of ${budget.calls} calls for ${scope} spent`;
  if (budget.costUsd !== undefined && spent.costUsd >= budget.costUsd)
    return `${window} budget of $${budget.costUsd} for ${scope} spent`;
  if (budget.calls !== undefined && spent.calls + cost.calls > budget.calls)
    return `estimated ${cost.calls} calls exceed what is left of the ${window} budget for ${scope}`;
  if (budget.costUsd !== undefined && spent.costUsd + cost.costUsd > budget.costUsd)
    return `estimated $${cost.costUsd} exceeds what is left of the ${window} budget for ${scope}`;
  return undefined;
}
