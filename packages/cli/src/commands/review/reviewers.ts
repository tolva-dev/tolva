import type { ReviewOutcome } from '@tolva/core';
import { withWorktree } from '../../worktree.ts';
import { coderabbitReview } from './external/coderabbit.ts';
import { refuteExternal } from './external/refute.ts';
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
  const read = external.filter((outcome): outcome is ReviewOutcome => outcome !== 'waiting');
  const outcomes = request.ctx.config.repo?.review?.refuteExternal
    ? await refuted(request, read)
    : read;
  if (!reviewers.includes('tolva')) return { external: outcomes };
  return { own: await codeReview(request), external: outcomes };
}

async function refuted(request: ReviewRequest, outcomes: ReviewOutcome[]) {
  if (!outcomes.some((outcome) => outcome.findings.length > 0)) return outcomes;
  const { ctx, agentsFor, head, pull } = request;
  const { refuter } = agentsFor(ctx.config.owner?.agents?.order, ctx.system);
  return withWorktree(ctx.cwd, head, (cwd) =>
    Promise.all(outcomes.map((outcome) => refuteExternal(outcome, { refuter, cwd, pull }))),
  );
}
