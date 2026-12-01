import type { ReviewOutcome } from '@tolva/core';
import type { Forge, SubmittedReview } from '@tolva/forge';
import { findingOf } from './findings.ts';

/** Copilot submits its review as the reviewer app and writes its inline comments as `Copilot`. */
const logins = ['copilot-pull-request-reviewer[bot]', 'Copilot'];
const unreviewed = ["wasn't able to review", 'was unable to review'];
const names = { reviewer: 'copilot', reviewerName: 'Copilot', refuter: 'none', refuted: 0 };

/** Reads Copilot's review of the head: its submitted review says it finished, its comments are the findings. */
export async function copilotReview(
  forge: Forge,
  number: number,
  head: string,
): Promise<ReviewOutcome | 'waiting'> {
  const review = (await forge.submittedReviews(number)).findLast(
    (candidate) => isCopilot(candidate.author) && candidate.commitId === head,
  );
  if (!review) return 'waiting';
  if (skipped(review)) {
    const error = 'Copilot did not review this head (no reviewable files)';
    return { status: 'error', ...names, findings: [], error };
  }
  const current = (await forge.reviewComments(number)).filter(
    (c) => isCopilot(c.author) && c.line !== null && !c.resolved,
  );
  const findings = current.flatMap(findingOf);
  return {
    status: 'ran',
    ...names,
    findings,
    summary: `Copilot left ${findings.length} open comment(s).`,
  };
}

function isCopilot(author: string) {
  return logins.includes(author);
}

function skipped(review: SubmittedReview) {
  return unreviewed.some((phrase) => review.body.includes(phrase));
}
