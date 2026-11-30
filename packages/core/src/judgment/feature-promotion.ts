import type { RunEvent } from '../events/run-event.ts';
import type { RuntimeResult } from '../events/runtime-payloads.ts';
import type { Feature } from '../model/features.ts';

/** How many consecutive passing records every claim of a `goal` feature needs to be promoted. */
export const defaultPromoteAfter = 3;

/** Each claim's default-branch results, newest first, keyed by `claimKey`. */
export type ClaimRuns = ReadonlyMap<string, readonly RuntimeResult[]>;

/** How far a feature is from promotion: the claims that passed enough records in a row. */
export interface Readiness {
  ready: boolean;
  passing: string[];
}

/**
 * Pure: whether a `goal` feature is ready to become `invariant`: it has claims, parses cleanly, and
 * its every claim's newest `after` default-branch results all passed.
 */
export function promotionReadiness(
  feature: Feature,
  runs: ClaimRuns,
  after: number = defaultPromoteAfter,
): Readiness {
  const passing = feature.claims.filter((claim) =>
    passedInARow(runs.get(claimKey(feature.id, claim)) ?? [], after),
  );
  const eligible = feature.status === 'goal' && feature.issues.length === 0;
  const ready = eligible && feature.claims.length > 0 && passing.length === feature.claims.length;
  return { ready, passing };
}

/** Pure: whether one claim's newest `after` results all passed; fewer results never do. */
export function passedInARow(results: readonly RuntimeResult[], after: number): boolean {
  const newest = results.slice(0, after);
  return newest.length >= after && newest.every((result) => result === 'pass');
}

/**
 * Pure: each claim's results on the default branch, newest first, from `claim/result` events
 * given newest first: the head side of the repository-level ones, recorded after `since` if given.
 */
export function claimRuns(events: readonly RunEvent[], since?: string): ClaimRuns {
  return events.reduce((runs, event) => {
    if (event.kind !== 'claim/result' || event.subject.kind !== 'repository') return runs;
    if (event.payload.side !== 'head' || (since !== undefined && event.at <= since)) return runs;
    const key = claimKey(event.payload.feature, event.payload.claim);
    return runs.set(key, [...(runs.get(key) ?? []), event.payload.result]);
  }, new Map<string, RuntimeResult[]>());
}

/** Pure: the key a feature's claim is looked up by. */
export function claimKey(feature: string, claim: string): string {
  return `${feature}\0${claim}`;
}
