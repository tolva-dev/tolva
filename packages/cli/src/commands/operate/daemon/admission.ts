import type { ForgeQuota } from '@tolva/forge';
import {
  costSpent,
  defaultQuotaReserve,
  dailyBudgetsOf,
  heldKinds,
  limitedBy,
  machineSpentQuery,
  overDailyBudget,
  overMachineBudget,
  quotaLimit,
  spentByAll,
  repositorySubject,
  spentQuery,
  spentToday,
  tierOf,
  writeLimitsOf,
  type BudgetConfig,
  type EventReader,
  type MachineBudget,
  type SchedulerPolicy,
  type SubscriptionCeilings,
  type WorkItem,
  type WorkKind,
  type Write,
  type WriteLimits,
} from '@tolva/core';
import { budgetWorkOf, usesAgent } from './limits.ts';
import { monthlyLimit } from './monthly.ts';
import { subscriptionLimit } from './subscription.ts';

/** The limits a repository's own config sets; each only lowers the owner's. */
export interface RepoLimits {
  budget?: BudgetConfig | undefined;
  writes?: WriteLimits | undefined;
  /** `build.wip`: open Build implementation pull requests the sweep allows before proposing more. */
  buildWip?: number | undefined;
}

/** A repository as admission sees it: its own limits, whether it is held, and its forge quota. */
export interface RepoAdmission extends RepoLimits {
  held?: string | undefined;
  /** What its credential has left of the forge's rate limit, read when the item is admitted. */
  quota?: ForgeQuota | undefined;
  /** Its scheduler policy, which places an item in the tier the quota reserve reads. */
  policy?: SchedulerPolicy | undefined;
}

/** The owner's limits and the run log the counters are read from. */
export interface AdmissionSources {
  read: EventReader;
  budget?: BudgetConfig | undefined;
  writes?: WriteLimits | undefined;
  /** The owner's machine-wide daily and monthly budget over every repository (`scheduler.budget`). */
  machine?: MachineBudget | undefined;
  /** The share of a forge quota kept for the reserve tiers (`scheduler.quota.reserve`). */
  quotaReserve?: number | undefined;
  /** The owner's subscription utilization ceilings per window (`agents.limits.subscription`). */
  subscription?: SubscriptionCeilings | undefined;
  now(): Date;
}

/**
 * Why the scheduler holds an item back, in order: the hold for kinds that change code, branches,
 * or history; the forge quota, exhausted or inside the reserve for the item's tier; a subscription window at its ceiling; the model budgets for items
 * that call a model (today's machine-wide, this month's machine-wide and repository, today's
 * repository and kind), against the item's `cost` estimate; and the write rate an item's write would exceed.
 */
export function admission(
  item: WorkItem,
  repo: RepoAdmission,
  sources: AdmissionSources,
): string | undefined {
  return (
    holdLimit(item, repo) ??
    forgeQuotaLimit(item, repo, sources) ??
    subscriptionLimit(item, sources) ??
    machineLimit(item, sources) ??
    monthlyLimit(item, repo, sources) ??
    budgetLimit(item, repo, sources) ??
    writeLimit(item, repo, sources)
  );
}

function holdLimit(item: WorkItem, repo: RepoAdmission) {
  return repo.held && heldKinds.includes(item.kind) ? repo.held : undefined;
}

function forgeQuotaLimit(item: WorkItem, repo: RepoAdmission, sources: AdmissionSources) {
  const now = sources.now();
  const tier = tierOf(item, repo.policy ?? {}, now);
  return quotaLimit(repo.quota, tier, sources.quotaReserve ?? defaultQuotaReserve, now);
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
