import type { ReviewOutcome } from '@tolva/core';
import { CliError } from '../../../runtime/cli/errors.ts';
import type { Registry } from '../../../runtime/registry.ts';
import { withWorktree } from '../../../runtime/git/worktree.ts';
import { refuteExternal } from './external/refute.ts';
import { codeReview, type ReviewRequest } from './kinds.ts';
import { panelCodeReview } from './panel-request.ts';
import type { PanelReview } from './panel.ts';

/** `tolva`, the own reviewer, or the id of a registered external reviewer. */
export type Reviewer = string;

export interface CodeReviews {
  own?: ReviewOutcome;
  /** The panel behind `own`, when the code was reviewed by one. */
  panel?: PanelReview;
  external: ReviewOutcome[];
}

/** Runs tolva's own reviewer and reads the external ones; waits while any external one is still running. */
export async function codeReviews(
  request: ReviewRequest,
  number: number,
  reviewers: Reviewer[],
  registered: Registry['reviewers'],
): Promise<CodeReviews | 'waiting'> {
  const external = await Promise.all(
    reviewers
      .filter((id) => id !== 'tolva')
      .map((id) => reviewerOf(registered, id).read(request.forge, number, request.head)),
  );
  if (external.includes('waiting')) return 'waiting';
  const read = external.filter((outcome): outcome is ReviewOutcome => outcome !== 'waiting');
  const outcomes = request.ctx.config.repo?.review?.refuteExternal
    ? await refuted(request, read)
    : read;
  if (!reviewers.includes('tolva')) return { external: outcomes };
  const panel = request.panel === undefined ? undefined : await panelCodeReview(request);
  if (panel) return { own: panel.outcome, panel, external: outcomes };
  return { own: await codeReview(request), external: outcomes };
}

function reviewerOf(registered: Registry['reviewers'], id: string) {
  const reviewer = registered.find((entry) => entry.id === id);
  if (!reviewer)
    throw new CliError(`review.code names ${id}, but no plugin registers that reviewer`);
  return reviewer;
}

async function refuted(request: ReviewRequest, outcomes: ReviewOutcome[]) {
  if (!outcomes.some((outcome) => outcome.findings.length > 0)) return outcomes;
  const { ctx, agentsFor, head, pull } = request;
  const { refuter } = agentsFor(ctx);
  return withWorktree(ctx.cwd, head, (cwd) =>
    Promise.all(outcomes.map((outcome) => refuteExternal(outcome, { refuter, cwd, pull }))),
  );
}
