import type { LandDecision } from '@tolva/core';
import type { PullRequestDetails } from '@tolva/forge';

export type LandState =
  | 'draft'
  | 'manual'
  | 'unverified'
  | 'pending'
  | 'updating'
  | 'conflict'
  | 'blocked'
  | 'merging'
  | 'held';

export interface LandStep {
  state: LandState;
  action?: 'update' | 'merge' | 'escalate';
  reason: string;
}

const mergeable = new Set(['clean', 'unstable', 'has_hooks']);

export function nextStep(
  pull: PullRequestDetails,
  verified: boolean,
  decision: LandDecision,
  repairable = false,
): LandStep {
  if (pull.draft) return { state: 'draft', reason: 'the pull request is a draft' };
  if (decision.action !== 'merge')
    return { state: 'manual', reason: 'no land rule allows tolva to merge this change' };
  if (!verified)
    return {
      state: 'unverified',
      reason: `tolva/verify has not passed on ${pull.headSha.slice(0, 7)}`,
    };
  if (pull.mergeable === null)
    return { state: 'pending', reason: 'GitHub is still computing mergeability' };
  if (pull.mergeableState === 'behind') {
    return {
      state: 'updating',
      action: 'update',
      reason: 'the base moved; bringing it in for a new verification',
    };
  }
  if (pull.mergeableState === 'dirty' && repairable) {
    return {
      state: 'conflict',
      reason: 'the pull request conflicts with its base; Revise asks its author to rebase',
    };
  }
  if (pull.mergeableState === 'dirty') {
    return {
      state: 'conflict',
      action: 'escalate',
      reason: 'the pull request conflicts with its base',
    };
  }
  if (!mergeable.has(pull.mergeableState)) {
    return {
      state: 'blocked',
      action: 'escalate',
      reason: `GitHub reports the merge as ${pull.mergeableState}`,
    };
  }
  return {
    state: 'merging',
    action: 'merge',
    reason: 'verified on the current base and allowed by a land rule',
  };
}
