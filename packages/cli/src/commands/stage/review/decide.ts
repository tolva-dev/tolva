import type { Step, Observed } from '@tolva/core';
import type { ForgeView, PullRequestDetails } from '@tolva/forge';
import { heldBy } from '../../../runtime/stage/hold.ts';

export const alreadyReviewed = 'this head is already reviewed';

export interface ReviewSnapshot extends Observed {
  pull: PullRequestDetails;
  head: string;
  reviewed: boolean;
  gated: boolean;
}

export async function readReview(forge: ForgeView, number: number): Promise<ReviewSnapshot> {
  const [pull, held] = await Promise.all([forge.pullRequest(number), heldBy(forge)]);
  const checks = await forge.checks(pull.headSha);
  return {
    pull,
    head: pull.headSha,
    reviewed: checks.some((c) => c.name === 'tolva/review' && c.conclusion !== 'pending'),
    gated: checks.some((c) => c.name === 'tolva/verify' && c.conclusion === 'success'),
    ...(held && { held }),
  };
}

/** Pure: review a head once, after the gate passed on it; `force` reviews regardless. */
export function decideReview(snapshot: ReviewSnapshot, force: boolean): Step {
  const action = {
    kind: 'review' as const,
    subject: `#${snapshot.pull.number}`,
    expected: { head: snapshot.head },
    reason: 'review this head',
  };
  if (force) return { action };
  if (snapshot.reviewed) return { action: undefined, reason: alreadyReviewed };
  if (!snapshot.gated)
    return { action: undefined, reason: 'waiting for tolva/verify to pass on this head' };
  return { action };
}
