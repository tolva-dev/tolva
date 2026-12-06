import type { EventQuery } from '../events/query.ts';
import type { DailyBudget } from './budget.ts';
import { counterRows, overBudget, type Spent } from './spent.ts';

/** Midnight UTC of the first day of the month `now` falls in: the start of every monthly window. */
export function monthStart(now: Date): string {
  return `${now.toISOString().slice(0, 7)}-01T00:00:00.000Z`;
}

/** The `agent/report` events of this UTC month: of one repository, or of every one. */
export function monthSpentQuery(now: Date, repo?: string): EventQuery {
  return {
    ...(repo !== undefined && { repo }),
    kind: 'agent/report',
    since: monthStart(now),
    limit: counterRows,
  };
}

/** Why this month's budget of a scope stops more calls, counted like the daily ones. */
export function overMonthlyBudget(spent: Spent, budget: DailyBudget, scope: string, cost?: Spent) {
  return overBudget(spent, budget, scope, cost, 'monthly');
}
