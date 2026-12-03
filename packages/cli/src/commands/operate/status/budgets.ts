import {
  machineSpentQuery,
  spentByAll,
  spentQuery,
  type BudgetConfig,
  type DailyBudget,
  type EventReader,
  type Spent,
} from '@tolva/core';

/** One daily model budget today: what was spent, and the limit (null without one). */
export interface BudgetRow {
  /** `machine`, or the repository's `owner/name`. */
  scope: string;
  spent: Spent;
  limit: { calls: number | null; costUsd: number | null };
}

export interface BudgetSources {
  read: EventReader;
  repositories: readonly string[];
  /** The owner's `scheduler.budget`. */
  machine?: DailyBudget | undefined;
  /** The owner's `agents.budget`, whose `daily` applies to each repository. */
  budget?: BudgetConfig | undefined;
  now: Date;
}

/** Today's spend against the machine-wide budget and each repository's owner budget. */
export function budgetsToday(sources: BudgetSources): BudgetRow[] {
  const machine = row(
    'machine',
    spentByAll(sources.read(machineSpentQuery(sources.now))),
    sources.machine,
  );
  const repositories = sources.repositories.map((repo) =>
    row(repo, spentByAll(sources.read(spentQuery(repo, sources.now))), sources.budget?.daily),
  );
  return [machine, ...repositories];
}

function row(scope: string, spent: Spent, budget: DailyBudget | undefined): BudgetRow {
  return {
    scope,
    spent,
    limit: { calls: budget?.calls ?? null, costUsd: budget?.costUsd ?? null },
  };
}
