import {
  costSpent,
  dailyBudgetsOf,
  heldKinds,
  limitedBy,
  machineSpentQuery,
  overDailyBudget,
  overMachineBudget,
  spentByAll,
  repositorySubject,
  spentQuery,
  spentToday,
  writeLimitsOf,
  type BudgetConfig,
  type DailyBudget,
  type EventReader,
  type WorkItem,
  type WorkKind,
  type Write,
  type WriteLimits,
} from '@tolva/core';
import { budgetWorkOf, usesAgent } from './limits.ts';

/** The limits a repository's own config sets; each only lowers the owner's. */
export interface RepoLimits {
  budget?: BudgetConfig | undefined;
  writes?: WriteLimits | undefined;
  /** `build.wip`: open Build implementation pull requests the sweep allows before proposing more. */
  buildWip?: number | undefined;
}

/** A repository as admission sees it: its own limits and whether it is held. */
export interface RepoAdmission extends RepoLimits {
  held?: string | undefined;
}

/** The owner's limits and the run log the counters are read from. */
export interface AdmissionSources {
  read: EventReader;
  budget?: BudgetConfig | undefined;
  writes?: WriteLimits | undefined;
  /** The owner's machine-wide daily budget over every repository (`scheduler.budget`). */
  machine?: DailyBudget | undefined;
  now(): Date;
}

/**
 * Why the scheduler holds an item back, in order: the hold for kinds that change code, branches,
 * or history; today's model budgets (machine, repository, kind) for items that call a model,
 * against the item's `cost` estimate; and the write rate an item's write would exceed.
 */
export function admission(
  item: WorkItem,
  repo: RepoAdmission,
  sources: AdmissionSources,
): string | undefined {
  return (
    holdLimit(item, repo) ??
    machineLimit(item, sources) ??
    budgetLimit(item, repo, sources) ??
    writeLimit(item, repo, sources)
  );
}

function holdLimit(item: WorkItem, repo: RepoAdmission) {
  return repo.held && heldKinds.includes(item.kind) ? repo.held : undefined;
}

function machineLimit(item: WorkItem, sources: AdmissionSources) {
  if (!usesAgent(item.kind) || !sources.machine) return undefined;
  const spent = spentByAll(sources.read(machineSpentQuery(sources.now())));
  return overMachineBudget(spent, sources.machine, costSpent(item.cost));
}

function budgetLimit(item: WorkItem, repo: RepoLimits, sources: AdmissionSources) {
  if (!usesAgent(item.kind)) return undefined;
  const work = budgetWorkOf(item.kind);
  const spent = spentToday(sources.read(spentQuery(item.repo, sources.now())), work);
  const budgets = dailyBudgetsOf(work, sources.budget, repo.budget);
  return overDailyBudget(spent, budgets, work, costSpent(item.cost));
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
