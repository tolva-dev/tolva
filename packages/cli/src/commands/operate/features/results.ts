import type { RunEvent, RuntimeResult } from '@tolva/core';
import type { FeatureView } from '../../feature/views.ts';
import type { ClaimResults } from './groups.ts';

/**
 * Each feature claim's newest default-branch result, in claim order: the head side of the
 * repository-level `claim/result` events, given newest first.
 */
export function claimResultsOf(
  views: readonly FeatureView[],
  events: readonly RunEvent[],
): ClaimResults {
  const latest = newestByClaim(events);
  return new Map(
    views.map((view) => [
      view.id,
      view.claims.map((claim) => latest.get(keyOf(view.id, claim)) ?? null),
    ]),
  );
}

function newestByClaim(events: readonly RunEvent[]): Map<string, RuntimeResult> {
  const results = events.flatMap((event) =>
    event.kind === 'claim/result' &&
    event.subject.kind === 'repository' &&
    event.payload.side === 'head'
      ? [[keyOf(event.payload.feature, event.payload.claim), event.payload.result] as const]
      : [],
  );
  return new Map(results.toReversed());
}

function keyOf(feature: string, claim: string): string {
  return `${feature}\0${claim}`;
}
