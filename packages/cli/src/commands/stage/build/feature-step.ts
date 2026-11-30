import { featuresGoalLabel, featuresProposedLabel, specApprovedLabel } from '@tolva/core';
import type { ClosedPullRequest, Issue, OpenPullRequest } from '@tolva/forge';

/** What an approved idea needs next on the way to its features being `goal`. */
export type FeatureStep =
  { kind: 'propose' } | { kind: 'label' | 'open' | 'merged' | 'closed'; pull: number };

/** Pure: the branch an idea's feature pull request comes from, one per idea. */
export function featuresBranch(idea: number): string {
  return `tolva/build/features-${idea}`;
}

/** Pure: the open approved ideas whose features are not `goal` yet, oldest first, or only `only`. */
export function approvedIdeas(open: readonly Issue[], only?: number): Issue[] {
  return open
    .filter((idea) => idea.state === 'open' && idea.labels.includes(specApprovedLabel))
    .filter((idea) => !idea.labels.includes(featuresGoalLabel))
    .filter((idea) => only === undefined || idea.number === only)
    .toSorted((a, b) => a.number - b.number);
}

/**
 * Pure: the step an approved idea is at, from its feature branch's pull requests. A merged one
 * wins; an open one needs its label when the idea lacks it; one closed unmerged waits while the
 * idea is labeled, and is proposed again once an owner removes the label.
 */
export function featureStep(
  idea: Issue,
  open: readonly OpenPullRequest[],
  closed: readonly ClosedPullRequest[],
): FeatureStep {
  const branch = featuresBranch(idea.number);
  const labeled = idea.labels.includes(featuresProposedLabel);
  const merged = closed.find((pull) => pull.headRef === branch && pull.merged);
  if (merged) return { kind: 'merged', pull: merged.number };
  const opened = open.find((pull) => pull.headRef === branch);
  if (opened) return { kind: labeled ? 'open' : 'label', pull: opened.number };
  const declined = closed.find((pull) => pull.headRef === branch);
  return declined && labeled ? { kind: 'closed', pull: declined.number } : { kind: 'propose' };
}

/** Pure: whether the step writes anything; an open or declined pull request waits for people. */
export function stepDue(step: FeatureStep): boolean {
  return step.kind === 'propose' || step.kind === 'label' || step.kind === 'merged';
}
