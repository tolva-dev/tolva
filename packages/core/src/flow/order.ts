import { scoreOf, tierOf, tierOrder, type SchedulerPolicy, type TierName } from './tiers.ts';
import { workSubjectText, type WorkItem } from './work-items.ts';

/** Each repository's scheduler policy by `owner/name`; a missing one is the default. */
export type SchedulerPolicies = Readonly<Record<string, SchedulerPolicy>>;

export interface Ordered {
  item: WorkItem;
  tier: TierName;
  /** The tier's place in the item's repository policy; 0 goes first. */
  rank: number;
}

/**
 * Pure: the queue in the order it runs. By tier, then score within the tier, then `since` (oldest
 * first), then subject text; repositories take turns within a tier so a busy one cannot starve others.
 */
export function order(items: readonly WorkItem[], policy: SchedulerPolicies, now: Date): Ordered[] {
  const placed = items.map((item) => place(item, policy[item.repo] ?? {}, now));
  const ranks = [...new Set(placed.map((each) => each.rank))].sort((a, b) => a - b);
  return ranks.flatMap((rank) =>
    roundRobin(placed.filter((each) => each.rank === rank).sort(byPriority(now))),
  );
}

function place(item: WorkItem, policy: SchedulerPolicy, now: Date): Ordered {
  const tier = tierOf(item, policy, now);
  return { item, tier, rank: tierOrder(policy).indexOf(tier) };
}

function byPriority(now: Date) {
  return (a: Ordered, b: Ordered): number =>
    compareScores(scoreOf(b.item, b.tier, now), scoreOf(a.item, a.tier, now)) ||
    sinceOf(a.item) - sinceOf(b.item) ||
    text(a.item).localeCompare(text(b.item)) ||
    a.item.kind.localeCompare(b.item.kind) ||
    a.item.id.localeCompare(b.item.id);
}

function compareScores(a: number[], b: number[]): number {
  const index = a.findIndex((value, at) => value !== b[at]);
  if (index === -1) return 0;
  return (a[index] ?? 0) > (b[index] ?? 0) ? 1 : -1;
}

function sinceOf(item: WorkItem): number {
  const since = item.facts.since === undefined ? Number.NaN : Date.parse(item.facts.since);
  return Number.isNaN(since) ? Number.MAX_SAFE_INTEGER : since;
}

function text(item: WorkItem): string {
  return workSubjectText(item.repo, item.subject);
}

/** Interleaves repositories, each in its own order, starting with the one whose best item leads. */
function roundRobin(sorted: Ordered[]): Ordered[] {
  const repos = [...new Set(sorted.map((each) => each.item.repo))];
  const lanes = repos.map((repo) => sorted.filter((each) => each.item.repo === repo));
  const depth = Math.max(0, ...lanes.map((lane) => lane.length));
  return Array.from({ length: depth }, (_, turn) =>
    lanes.flatMap((lane) => lane.slice(turn, turn + 1)),
  ).flat();
}
