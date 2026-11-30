import {
  claimRuns,
  promotionReadiness,
  withFeatureStatus,
  type FeatureFile,
  type RunEvent,
} from '@tolva/core';
import type { ClosedPullRequest, OpenPullRequest } from '@tolva/forge';
import type { FeaturePull } from '../pull.ts';

/** Where a `goal` feature is on its way to `invariant`. */
export type PromotionStep =
  { kind: 'propose' } | { kind: 'open'; pull: number } | { kind: 'waiting'; reason: string };

export interface PromotionInputs {
  /** `claim/result` events, newest first. */
  events: readonly RunEvent[];
  open: readonly OpenPullRequest[];
  closed: readonly ClosedPullRequest[];
  /** Consecutive passing records each claim needs. */
  after: number;
}

/** Pure: the branch a feature's promotion comes from, one per feature. */
export function promoteBranch(id: string): string {
  return `tolva/features/promote-${id}`;
}

/**
 * Pure: the step a `goal` feature is at. An open promotion waits for the owner; otherwise every
 * claim needs `after` passing records in a row, counted after a declined promotion was closed.
 */
export function promotionStep(feature: FeatureFile, inputs: PromotionInputs): PromotionStep {
  const branch = promoteBranch(feature.id);
  const opened = inputs.open.find((pull) => pull.headRef === branch);
  if (opened) return { kind: 'open', pull: opened.number };
  const declined = lastDeclined(inputs.closed, branch);
  const runs = claimRuns(inputs.events, declined?.closedAt);
  const { ready, passing } = promotionReadiness(feature, runs, inputs.after);
  if (ready) return { kind: 'propose' };
  const since = declined ? ` since #${declined.number} was declined` : '';
  const reason = `${passing.length}/${feature.claims.length} claim(s) passed the last ${inputs.after} records${since}`;
  return { kind: 'waiting', reason };
}

/** Pure: the pull request that moves a `goal` feature to `invariant`. */
export function promotedFeature(feature: FeatureFile, after: number): FeaturePull {
  const body = [
    `Every claim of \`${feature.id}\` (${feature.title}) passed on the default branch in the last ` +
      `${after} records, so tolva proposes moving it from \`goal\` to \`invariant\`. **Merging it ` +
      'is the owner’s approval**: from then on, a change that breaks one of its claims fails Verify.',
    ['**Claims**', '', ...feature.claims.map((claim) => `- ${claim}`)].join('\n'),
    'Closing it keeps the feature `goal`; tolva proposes it again only after the claims pass ' +
      `${after} more records. tolva never moves a feature back to \`goal\` by itself.`,
  ].join('\n\n');
  return {
    branch: promoteBranch(feature.id),
    title: `feat(features): promote ${feature.id} to invariant`,
    body,
    changes: [{ path: feature.path, content: withFeatureStatus(feature.text, 'invariant') }],
  };
}

function lastDeclined(closed: readonly ClosedPullRequest[], branch: string) {
  return closed
    .filter((pull) => pull.headRef === branch && !pull.merged)
    .toSorted((a, b) => a.closedAt.localeCompare(b.closedAt))
    .at(-1);
}
