import { needsHumanLabel } from '@tolva/core';
import { ownOrigins } from '../../stage/rejection.ts';
import { staleDays, type WaitingReason } from './reasons.ts';
import type { PullResults } from './results.ts';

/** The results that are about the pull request's current head, and how many days it is old. */
export type OnHead = Pick<PullResults, 'land' | 'review' | 'revise'> & { age: number };

type Detect = (seen: OnHead) => string | undefined;

/** Why the pull request waits for this reason, as the stage that stopped said; undefined when it does not. */
export const detectors: Record<WaitingReason, Detect> = {
  decision: ({ land, review }) => {
    if (land?.step.state === 'deciding') return land.step.reason;
    if (review?.verdict !== 'needs-decision') return undefined;
    return review.reason ?? 'tolva/review needs a decision from a person';
  },
  'needs-human': ({ land }) =>
    land?.labels?.includes(needsHumanLabel) ? land.step.reason : undefined,
  conflict: ({ land, revise }) => {
    if (revise?.repair === 'conflict') return revise.reason;
    const own = ownOrigins.includes(land?.origin ?? '');
    return land?.step.state === 'conflict' && own && !revise ? land.step.reason : undefined;
  },
  manual: ({ land }) => (land?.step.state === 'manual' ? land.step.reason : undefined),
  stale: ({ age }) =>
    age >= staleDays ? `the head has not changed for ${Math.floor(age)} days` : undefined,
};

/** The results of `pull` on `head` only, so a verdict on an older head is not taken for this one. */
export function onHead(pull: PullResults, head: string, age: number): OnHead {
  const current = stages.filter((stage) => pull[stage]?.head === head);
  return { age, ...Object.fromEntries(current.map((stage) => [stage, pull[stage]])) } as OnHead;
}

const stages = ['land', 'review', 'revise'] as const;
