import {
  costSpent,
  monthSpentQuery,
  monthlyBudgetOf,
  overMonthlyBudget,
  spentByAll,
  type DailyBudget,
  type WorkItem,
} from '@tolva/core';
import type { AdmissionSources, RepoLimits } from './admission.ts';
import { usesAgent } from './limits.ts';

/** Why this month's model budgets hold an item back: the machine's, then its repository's. */
export function monthlyLimit(
  item: WorkItem,
  repo: RepoLimits,
  sources: AdmissionSources,
): string | undefined {
  if (!usesAgent(item.kind)) return undefined;
  const repository = monthlyBudgetOf(sources.budget, repo.budget);
  return (
    over(item, sources, sources.machine?.monthly, 'the machine') ??
    over(item, sources, repository, 'the repository', item.repo)
  );
}

function over(
  item: WorkItem,
  sources: AdmissionSources,
  budget: DailyBudget | undefined,
  scope: string,
  repo?: string,
): string | undefined {
  if (budget?.calls === undefined && budget?.costUsd === undefined) return undefined;
  const spent = spentByAll(sources.read(monthSpentQuery(sources.now(), repo)));
  return overMonthlyBudget(spent, budget, scope, costSpent(item.cost));
}
