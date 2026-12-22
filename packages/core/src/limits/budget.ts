import { lowered } from './lower.ts';

/** What one model call may spend: wall time and cost. */
export interface CallBudget {
  timeoutMs?: number | undefined;
  maxCostUsd?: number | undefined;
}

/** What may be spent on model calls in a UTC day (or, as `monthly`, a UTC calendar month). */
export interface DailyBudget {
  calls?: number | undefined;
  costUsd?: number | undefined;
}

/**
 * `agents.budget` in the owner config, and the same shape in a repository's config, which may
 * only lower it. Call budgets are per agent kind (`review`, `fix-signals`); daily budgets per
 * repository and per kind of work, the `stage` an `agent/report` event names.
 */
export interface BudgetConfig extends CallBudget {
  kinds?: Partial<Record<string, CallBudget | undefined>> | undefined;
  daily?: (DailyBudget & { kinds?: Record<string, DailyBudget> | undefined }) | undefined;
  /** What one repository may spend on model calls in a UTC calendar month. */
  monthly?: DailyBudget | undefined;
}

/** `scheduler.budget` in the owner config: over every repository, per day and per month. */
export interface MachineBudget extends DailyBudget {
  monthly?: DailyBudget | undefined;
}

/** The daily budgets that apply to one kind of work: the repository's total and the kind's own. */
export interface DailyBudgets {
  repository: DailyBudget;
  kind: DailyBudget;
}

/** Twenty minutes per call, as `review.budgetMinutes` defaulted to; no cost or daily limit. */
export const defaultCallBudget: CallBudget = { timeoutMs: 20 * 60_000 };

/** The budget of one call of a kind: the kind's own over the general one, each repo-lowered. */
export function callBudgetOf(kind: string, owner?: BudgetConfig, repo?: BudgetConfig): CallBudget {
  const field = (key: keyof CallBudget, config?: BudgetConfig) =>
    config?.kinds?.[kind]?.[key] ?? config?.[key];
  return defined({
    timeoutMs: lowered(
      field('timeoutMs', owner) ?? defaultCallBudget.timeoutMs,
      field('timeoutMs', repo),
    ),
    maxCostUsd: lowered(field('maxCostUsd', owner), field('maxCostUsd', repo)),
  });
}

/** The daily budgets of a kind of work in one repository; a repository only lowers the owner's. */
export function dailyBudgetsOf(
  work: string,
  owner?: BudgetConfig,
  repo?: BudgetConfig,
): DailyBudgets {
  return {
    repository: lowerDaily(owner?.daily, repo?.daily),
    kind: lowerDaily(owner?.daily?.kinds?.[work], repo?.daily?.kinds?.[work]),
  };
}

/** The monthly budget of one repository; a repository only lowers the owner's. */
export function monthlyBudgetOf(owner?: BudgetConfig, repo?: BudgetConfig): DailyBudget {
  return lowerDaily(owner?.monthly, repo?.monthly);
}

function lowerDaily(owner: DailyBudget | undefined, repo: DailyBudget | undefined): DailyBudget {
  return defined({
    calls: lowered(owner?.calls, repo?.calls),
    costUsd: lowered(owner?.costUsd, repo?.costUsd),
  });
}

function defined<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, each]) => each !== undefined)) as T;
}
