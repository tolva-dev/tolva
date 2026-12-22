import type { Declined } from './declined.ts';
import type { Candidate, PullState } from './select.ts';

/** A candidate Land closed over the diff budget, proposed again with at most `limit` signals. */
export interface Split {
  rule: string;
  /** The oversized pull request, whose close does not cool the rule's branch down. */
  pull: number;
  limit: number;
}

/**
 * Pure: the rules whose newest close within the cool-down was over the diff budget and can still
 * be halved, from the declined candidates newest first. One signal cannot be split: it cools down.
 */
export function splitsOf(declined: readonly Declined[]): Split[] {
  const newest = declined.filter(
    (each, index) => declined.findIndex((other) => other.rule === each.rule) === index,
  );
  return newest.flatMap(({ rule, outcome, pull, fingerprints }) =>
    outcome === 'oversized' && pull !== undefined && fingerprints.length > 1
      ? [{ rule, pull, limit: Math.floor(fingerprints.length / 2) }]
      : [],
  );
}

/** Whether the declined candidate is one Improve splits rather than cools down. */
export function splitting(declined: Declined): boolean {
  return declined.outcome === 'oversized' && declined.fingerprints.length > 1;
}

/** The pull requests closed unmerged, without the oversized ones Improve splits. */
export function withoutSplit(pulls: PullState, splits: readonly Split[]): PullState {
  const numbers = new Set(splits.map((split) => split.pull));
  return { ...pulls, closed: pulls.closed.filter((pull) => !numbers.has(pull.number)) };
}

/** The candidates, each split one cut to its limit of signals. */
export function splitCandidates(candidates: Candidate[], splits: readonly Split[]): Candidate[] {
  return candidates.map((candidate) => {
    const split = splits.find((each) => each.rule === candidate.rule);
    return split ? { ...candidate, signals: candidate.signals.slice(0, split.limit) } : candidate;
  });
}
