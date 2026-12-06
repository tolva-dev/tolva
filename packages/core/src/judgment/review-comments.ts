import type { Forge, ModelFinding, ReviewOutcome, ReviewThreadComment } from '@tolva/plugin';

/** How a review app's outcome names it, as `{ reviewer: 'greptile', reviewerName: 'Greptile', ... }`. */
export type ReviewerNames = Pick<ReviewOutcome, 'reviewer' | 'refuter' | 'refuted'> & {
  reviewerName: string;
};

/**
 * The outcome of a review app whose findings are its open inline comments: those `author` left on
 * a line and nobody resolved, each read with `findingOf`.
 */
export async function openCommentsOutcome(
  forge: Pick<Forge, 'reviewComments'>,
  number: number,
  author: string,
  findingOf: (comment: ReviewThreadComment) => ModelFinding[],
  names: ReviewerNames,
): Promise<ReviewOutcome> {
  const current = (await forge.reviewComments(number)).filter(
    (c) => c.author === author && c.line !== null && !c.resolved,
  );
  const findings = current.flatMap(findingOf);
  return {
    status: 'ran',
    ...names,
    findings,
    summary: `${names.reviewerName} left ${findings.length} open comment(s).`,
  };
}
