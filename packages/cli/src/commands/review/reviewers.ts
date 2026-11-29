import type { ReviewOutcome } from '@tolva/core';
import { coderabbitReview } from './external/coderabbit.ts';
import { codeReview, type ReviewRequest } from './kinds.ts';

export type Reviewer = 'tolva' | 'coderabbit';

export interface CodeReviews {
  own?: ReviewOutcome;
  external: ReviewOutcome[];
}

/** Runs tolva's own reviewer and reads the external ones; waits while any external one is still running. */
export async function codeReviews(
  request: ReviewRequest,
  number: number,
  reviewers: Reviewer[],
): Promise<CodeReviews | 'waiting'> {
  const external = await Promise.all(
    reviewers
      .filter((name) => name === 'coderabbit')
      .map(() => coderabbitReview(request.forge, number, request.head)),
  );
  if (external.includes('waiting')) return 'waiting';
  const outcomes = external.filter((outcome): outcome is ReviewOutcome => outcome !== 'waiting');
  if (!reviewers.includes('tolva')) return { external: outcomes };
  return { own: await codeReview(request), external: outcomes };
}
