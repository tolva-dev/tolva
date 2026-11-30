import {
  dailyBudgetsOf,
  limitedBy,
  overDailyBudget,
  repositorySubject,
  spentQuery,
  spentToday,
  writeLimitsOf,
  type BudgetConfig,
  type EventReader,
  type WorkItem,
  type WorkKind,
  type Write,
  type WriteLimits,
} from '@tolva/core';
import { usesAgent } from './limits.ts';

/** The limits a repository's own config sets; each only lowers the owner's. */
export interface RepoLimits {
  budget?: BudgetConfig | undefined;
  writes?: WriteLimits | undefined;
}

/** The owner's limits and the run log the counters are read from. */
export interface AdmissionSources {
  read: EventReader;
  budget?: BudgetConfig | undefined;
  writes?: WriteLimits | undefined;
  now(): Date;
}

/**
 * Why the scheduler holds an item back, counted as the writer and the agent calls count: today's
 * model budgets for items that call a model, and the write rate an item's write would exceed.
 */
export function admission(
  item: WorkItem,
  repo: RepoLimits,
  sources: AdmissionSources,
): string | undefined {
  return budgetLimit(item, repo, sources) ?? writeLimit(item, repo, sources);
}

function budgetLimit(item: WorkItem, repo: RepoLimits, sources: AdmissionSources) {
  if (!usesAgent(item.kind)) return undefined;
  const spent = spentToday(sources.read(spentQuery(item.repo, sources.now())), item.kind);
  const budgets = dailyBudgetsOf(item.kind, sources.budget, repo.budget);
  return overDailyBudget(spent, budgets, item.kind);
}

/** The write an item of the kind would make first, where a rate limit can stop it in advance. */
const probes: Partial<Record<WorkKind, Write>> = {
  decision: {
    kind: 'issue-create',
    subject: repositorySubject,
    payload: { fingerprint: '', title: '', body: '', labels: [], role: 'decision' },
    expected: {},
    as: 'tolva',
    source: { command: 'operate:daemon' },
  },
};

function writeLimit(item: WorkItem, repo: RepoLimits, sources: AdmissionSources) {
  const probe = probes[item.kind];
  if (!probe) return undefined;
  const scope = { repo: item.repo, run: '', now: sources.now() };
  return limitedBy(probe, scope, writeLimitsOf(sources.writes, repo.writes), sources.read);
}
