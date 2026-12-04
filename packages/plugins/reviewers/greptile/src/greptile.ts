import type { ReviewOutcome } from '@tolva/core';
import type { Forge, Gate } from '@tolva/forge';
import { findingOf } from './findings.ts';

const author = 'greptile-apps[bot]';
const checkName = 'Greptile Review';
const summaryMarkers = ['<!-- greptile_comment -->', 'Greptile Summary', 'Greptile Overview'];
const names = { reviewer: 'greptile', reviewerName: 'Greptile', refuter: 'none', refuted: 0 };

/**
 * Reads Greptile's review of the head. Its status check says whether it finished; without one, its
 * summary for the head does. Its inline comments are the findings.
 */
export async function greptileReview(
  forge: Forge,
  number: number,
  head: string,
): Promise<ReviewOutcome | 'waiting'> {
  const gate = (await forge.checks(head)).find((check) => check.name === checkName);
  if (gate?.conclusion === 'pending') return 'waiting';
  if (gate && !['success', 'failure'].includes(gate.conclusion)) return skipped(gate);
  if (!gate && !(await summarized(forge, number, head))) return 'waiting';
  const current = (await forge.reviewComments(number)).filter(
    (c) => c.author === author && c.line !== null && !c.resolved,
  );
  const findings = current.flatMap(findingOf);
  return {
    status: 'ran',
    ...names,
    findings,
    summary: `Greptile left ${findings.length} open comment(s).`,
  };
}

function skipped(gate: Gate): ReviewOutcome {
  const error = `Greptile did not review this head (${gate.title ?? gate.description ?? gate.conclusion})`;
  return { status: 'error', ...names, findings: [], error };
}

/** Whether Greptile posted its summary for the head, as a review of it or a comment naming it. */
async function summarized(forge: Forge, number: number, head: string) {
  const [reviews, comments] = await Promise.all([
    forge.submittedReviews(number),
    forge.issueComments(number, 'pull'),
  ]);
  const reviewed = reviews.some((r) => isSummary(r) && r.commitId === head);
  return reviewed || comments.some((c) => isSummary(c) && c.body.includes(head.slice(0, 7)));
}

function isSummary(post: { author: string; body: string }) {
  return post.author === author && summaryMarkers.some((marker) => post.body.includes(marker));
}
