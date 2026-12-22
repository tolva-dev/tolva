import {
  machineSpentQuery,
  monthSpentQuery,
  spentByAll,
  spentQuery,
  type BudgetConfig,
  type DailyBudget,
  type EventReader,
  type MachineBudget,
  type Spent,
} from '@tolva/core';

/** One model budget: its window, what was spent in it, and the limit (null without one). */
export interface BudgetRow {
  /** `machine`, or the repository's `owner/name`. */
  scope: string;
  /** Today (UTC), or this calendar month for a monthly budget. */
  period: 'day' | 'month';
  spent: Spent;
  limit: { calls: number | null; costUsd: number | null };
}

export interface BudgetSources {
  read: EventReader;
  repositories: readonly string[];
  /** The owner's `scheduler.budget`. */
  machine?: MachineBudget | undefined;
  /** The owner's `agents.budget`, whose `daily` and `monthly` apply to each repository. */
  budget?: BudgetConfig | undefined;
  now: Date;
}

/**
 * Today's spend against the machine-wide budget and each repository's owner budget, then this
 * month's against each monthly budget the owner set.
 */
export function budgetsToday(sources: BudgetSources): BudgetRow[] {
  const { read, now, repositories } = sources;
  const daily = [
    row('machine', 'day', spentByAll(read(machineSpentQuery(now))), sources.machine),
    ...repositories.map((repo) =>
      row(repo, 'day', spentByAll(read(spentQuery(repo, now))), sources.budget?.daily),
    ),
  ];
  const monthly = [
    ...monthRow('machine', sources.machine?.monthly, () => read(monthSpentQuery(now))),
    ...repositories.flatMap((repo) =>
      monthRow(repo, sources.budget?.monthly, () => read(monthSpentQuery(now, repo))),
    ),
  ];
  return [...daily, ...monthly];
}

function monthRow(
  scope: string,
  budget: DailyBudget | undefined,
  events: () => ReturnType<EventReader>,
): BudgetRow[] {
  return budget ? [row(scope, 'month', spentByAll(events()), budget)] : [];
}

function row(
  scope: string,
  period: BudgetRow['period'],
  spent: Spent,
  budget: DailyBudget | undefined,
): BudgetRow {
  return {
    scope,
    period,
    spent,
    limit: { calls: budget?.calls ?? null, costUsd: budget?.costUsd ?? null },
  };
}
