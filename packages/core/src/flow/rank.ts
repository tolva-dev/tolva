import { fingerprint } from '../signals/fingerprint.ts';

/** Where a model may reorder a list code built; each is off until policy enables it. */
export const rankUses = ['improve', 'triage', 'methods'] as const;

export type RankUse = (typeof rankUses)[number];

/** `scheduler.rank` in a repository's config. */
export type RankPolicy = { [use in RankUse]?: boolean | undefined } & { max?: number | undefined };

export const defaultRankMax = 10;

/** One candidate as the model sees it: its id and the facts it is ranked on. */
export interface RankCandidate {
  id: string;
  facts: Readonly<Record<string, unknown>>;
}

/** A recorded `rank` result, read back as a fact. */
export interface RankFact {
  digest: string;
  order: readonly string[];
}

export function rankEnabled(policy: RankPolicy | undefined, use: RankUse): boolean {
  return policy?.[use] === true;
}

/** How many candidates one call may see. */
export function rankMax(policy: RankPolicy | undefined): number {
  return policy?.max ?? defaultRankMax;
}

/**
 * The leading items that tie on `tie`, at most `max`: the only list a model may reorder. Fewer than
 * two leaves nothing to rank.
 */
export function tiedLead<T>(sorted: readonly T[], tie: (item: T) => unknown, max: number): T[] {
  const [first] = sorted;
  if (first === undefined) return [];
  const end = sorted.findIndex((item) => tie(item) !== tie(first));
  const lead = sorted.slice(0, end === -1 ? sorted.length : end).slice(0, max);
  return lead.length >= 2 ? lead : [];
}

/** The digest a result is recorded against: the use, the purpose, and the candidates as given. */
export function rankDigest(
  use: RankUse,
  purpose: string,
  candidates: readonly RankCandidate[],
): string {
  return fingerprint(`rank/${use}`, purpose, JSON.stringify(candidates));
}

/** Whether the order names exactly the input ids, each once; anything else fails the call. */
export function isPermutation(ids: readonly string[], order: readonly string[]): boolean {
  return (
    order.length === ids.length &&
    new Set(order).size === ids.length &&
    ids.every((id) => order.includes(id))
  );
}

/**
 * Pure: the items with those a recorded order names first, in its order, and the rest as they
 * were. Without a fact for this digest the deterministic order stands.
 */
export function ranked<T>(
  sorted: readonly T[],
  idOf: (item: T) => string,
  fact: RankFact | undefined,
): T[] {
  if (!fact) return [...sorted];
  const named = fact.order.flatMap((id) => sorted.filter((item) => idOf(item) === id));
  return [...named, ...sorted.filter((item) => !fact.order.includes(idOf(item)))];
}
