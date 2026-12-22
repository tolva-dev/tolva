import { progressChange, type Action, type LandDecision, type Step } from '@tolva/core';
import type { PullRequestDetails } from '@tolva/forge';
import { ownedStep, type CloseOutcome } from './owned-step.ts';
import { progressFor } from './progress.ts';
import { rejectionStep } from './rejection.ts';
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
  | 'held'
  | 'merged'
  | 'rejected'
  | 'settled'
  | 'closed';

export interface LandStep {
  state: LandState;
  action?: 'update' | 'merge' | 'escalate' | 'close';
  reason: string;
  /** Why a `close` closes tolva's own change, for its comment and its `improve/declined` event. */
  close?: { outcome: CloseOutcome; reason: string };
}

export function nextStep(
  pull: PullRequestDetails,
  verified: boolean,
  decision: LandDecision,
  repairable = false,
): LandStep {
  if (pull.state === 'merged') return { state: 'merged', reason: 'the pull request is merged' };
  if (pull.state === 'closed') return { state: 'closed', reason: 'the pull request is closed' };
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

const kinds = { update: 'update-base', merge: 'merge' } as const;

/**
 * Pure: the step for a snapshot as at most one reconcile action, expecting the head, base, and
 * labels it saw. `payload.progress` is the progress label the pull request should carry ('' for
 * none); a step with nothing to do becomes a `label` action when the labels do not show it yet.
 */
export function decideLandStep(snapshot: LandSnapshot, now = new Date()): Step {
  const step = stepOf(snapshot, now);
  const progress = progressFor(step, snapshot) ?? '';
  const rejection = step.close ? { close: step.close.outcome, rejection: step.close.reason } : {};
  const of = (kind: Action['kind'], expected: Action['expected']): Step => ({
    action: {
      kind,
      subject: `#${snapshot.pull.number}`,
      expected,
      reason: step.reason,
      payload: { progress, ...rejection },
    },
  });
  const { head, base, labels } = snapshot;
  if (step.action === 'escalate' || step.action === 'close')
    return of(step.action, { head, labels });
  if (step.action) return of(kinds[step.action], { head, base, labels });
  if (!progressChange(labels, progress || undefined))
    return { action: undefined, reason: step.reason };
  return of('label', { labels });
}

export function stepOf(snapshot: LandSnapshot, now = new Date()): LandStep {
  const decision = { action: snapshot.allowed ? 'merge' : 'comment', rule: snapshot.rule } as const;
  const step = nextStep(snapshot.pull, snapshot.verified, decision, snapshot.repairable);
  const finished = step.state === 'merged' || step.state === 'closed';
  if (snapshot.rejection && !finished) return rejectionStep(snapshot.rejection);
  const settling = !finished && step.state !== 'draft' && snapshot.owned;
  const owned = settling ? ownedStep(settling, now) : undefined;
  if (owned) return owned;
  if (snapshot.waiting && step.state !== 'draft' && step.state !== 'manual')
    return { state: snapshot.waiting.state, reason: snapshot.waiting.reason };
  if (step.action === 'update' && snapshot.ahead !== undefined)
    return { state: 'queued', reason: `waiting in the merge train behind #${snapshot.ahead}` };
  return step;
}
