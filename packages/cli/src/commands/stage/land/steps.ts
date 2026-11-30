import type { LandDecision } from '@tolva/core';
import type { Step } from '@tolva/core';
import type { PullRequestDetails } from '@tolva/forge';
import type { LandSnapshot } from './snapshot.ts';

export type LandState =
  | 'draft'
  | 'manual'
  | 'unverified'
  | 'pending'
  | 'queued'
  | 'updating'
  | 'conflict'
  | 'blocked'
  | 'merging'
  | 'deciding'
  | 'held';

export interface LandStep {
  state: LandState;
  action?: 'update' | 'merge' | 'escalate';
  reason: string;
}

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
  if (pull.mergeability === 'unknown')
    return { state: 'pending', reason: 'the forge is still computing mergeability' };
  if (pull.mergeability === 'behind') {
    return {
      state: 'updating',
      action: 'update',
      reason: 'the base moved; bringing it in for a new verification',
    };
  }
  if (pull.mergeability === 'conflict' && repairable) {
    return {
      state: 'conflict',
      reason: 'the pull request conflicts with its base; Revise asks its author to rebase',
    };
  }
  if (pull.mergeability === 'conflict') {
    return {
      state: 'conflict',
      action: 'escalate',
      reason: 'the pull request conflicts with its base',
    };
  }
  if (pull.mergeability !== 'clean') {
    return {
      state: 'blocked',
      action: 'escalate',
      reason: `the forge reports the merge as ${pull.mergeability}`,
    };
  }
  return {
    state: 'merging',
    action: 'merge',
    reason: 'verified on the current base and allowed by a land rule',
  };
}

const kinds = { update: 'update-base', merge: 'merge', escalate: 'escalate' } as const;

/** Pure: the step for a snapshot as at most one reconcile action, expecting the head and base it saw. */
export function decideLandStep(snapshot: LandSnapshot): Step {
  const step = stepOf(snapshot);
  if (!step.action) return { action: undefined, reason: step.reason };
  const expected =
    step.action === 'escalate'
      ? { head: snapshot.head }
      : { head: snapshot.head, base: snapshot.base };
  return {
    action: {
      kind: kinds[step.action],
      subject: `#${snapshot.pull.number}`,
      expected,
      reason: step.reason,
    },
  };
}

export function stepOf(snapshot: LandSnapshot): LandStep {
  const decision = { action: snapshot.allowed ? 'merge' : 'comment', rule: snapshot.rule } as const;
  const step = nextStep(snapshot.pull, snapshot.verified, decision, snapshot.repairable);
  if (snapshot.waiting && step.state !== 'draft' && step.state !== 'manual')
    return { state: snapshot.waiting.state, reason: snapshot.waiting.reason };
  if (step.action === 'update' && snapshot.ahead !== undefined)
    return { state: 'queued', reason: `waiting in the merge train behind #${snapshot.ahead}` };
  return step;
}
