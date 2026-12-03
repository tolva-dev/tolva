import type { RankPolicy } from './rank.ts';
import type { WorkItem, WorkKind } from './work-items.ts';

/** The tiers in their default order: finish what is closest to done, then what others wait on. */
export const tierNames = [
  'merge-ready',
  'unblocking',
  'people-waiting',
  'decisions-defaulting',
  'revise',
  'verify-review',
  'improve',
  'ledger',
] as const;

export type TierName = (typeof tierNames)[number];

/** A repository's `scheduler` policy; listed tiers come first, the rest keep the default order. */
export interface SchedulerPolicy {
  tiers?: readonly TierName[] | undefined;
  defaultingWindowHours?: number | undefined;
  /** Bounded judgment: which `rank` uses are on, and how many candidates one call may see. */
  rank?: RankPolicy | undefined;
}

export const defaultingWindowHours = 24;

/** The tier each kind belongs to before its facts move it up. */
export const kindTiers: Readonly<Record<WorkKind, TierName>> = {
  merge: 'merge-ready',
  'update-base': 'unblocking',
  regenerate: 'unblocking',
  escalate: 'unblocking',
  decision: 'ledger',
  revise: 'revise',
  verify: 'verify-review',
  review: 'verify-review',
  improve: 'improve',
  triage: 'improve',
  'build-round': 'improve',
  'build-implement': 'improve',
  cases: 'improve',
  learn: 'ledger',
  ledger: 'ledger',
  record: 'ledger',
  promote: 'ledger',
  release: 'improve',
};

export function tierOrder(policy: SchedulerPolicy = {}): TierName[] {
  const listed = [...new Set(policy.tiers ?? [])];
  return [...listed, ...tierNames.filter((tier) => !listed.includes(tier))];
}

/** The best-placed tier the item's kind and facts qualify it for under the policy. */
export function tierOf(item: WorkItem, policy: SchedulerPolicy, now: Date): TierName {
  const order = tierOrder(policy);
  const qualified = candidates(item, policy, now);
  return order.find((tier) => qualified.includes(tier)) ?? kindTiers[item.kind];
}

function candidates(item: WorkItem, policy: SchedulerPolicy, now: Date): TierName[] {
  const { blocks = 0, waiting, deadline } = item.facts;
  return [
    kindTiers[item.kind],
    ...(blocks > 0 ? (['unblocking'] as const) : []),
    ...(waiting === 'person' ? (['people-waiting'] as const) : []),
    ...(defaultsSoon(deadline, policy, now) ? (['decisions-defaulting'] as const) : []),
  ];
}

function defaultsSoon(deadline: string | undefined, policy: SchedulerPolicy, now: Date): boolean {
  if (deadline === undefined) return false;
  const hours = policy.defaultingWindowHours ?? defaultingWindowHours;
  return Date.parse(deadline) - now.getTime() <= hours * 3_600_000;
}

const risks = { low: 1, medium: 2, high: 3 } as const;

/** The score within the tier, compared element by element; higher goes first. */
export function scoreOf(item: WorkItem, tier: TierName, now: Date): number[] {
  const { blocks = 0, deadline, score = 0, risk } = item.facts;
  if (tier === 'unblocking') return [blocks];
  if (tier === 'decisions-defaulting')
    return [deadline === undefined ? -Number.MAX_VALUE : now.getTime() - Date.parse(deadline)];
  if (tier === 'verify-review') return [risk ? risks[risk] : 0, score];
  if (tier === 'improve') return [score, item.facts.hotspot ?? 0];
  if (tier === 'revise') return [score];
  return [];
}
