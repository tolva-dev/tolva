import { attemptResultEvent } from '../../../runtime/recipes/attempts/record.ts';
import type { ReviewOutcome } from '@tolva/core';
import type { ReviewScope } from './events.ts';
import type { PanelReview } from './panel.ts';

/** One panel member's calls as a review outcome, under the member's index. */
export interface Member {
  member: number;
  outcome: ReviewOutcome;
}

/** One `attempt/result` for the panel's reviews, and one for its refutations when any ran. */
export function panelResultEvents(
  scope: ReviewScope,
  review: PanelReview,
  reviews: Member[],
  refuters: Member[],
) {
  const where = {
    repo: scope.repo,
    subject: { kind: 'pull' as const, number: scope.pull },
    version: scope.head,
    stage: 'review',
  };
  const skippedReviews = review.reviews.flatMap((each) =>
    'skipped' in each ? [each.skipped] : [],
  );
  const { outcome } = review;
  const findings = {
    confirmed: outcome.findings.length,
    refuted: outcome.refuted,
    disputed: outcome.disputed?.length ?? 0,
    unverified: outcome.unverified ?? 0,
  };
  return [
    attemptResultEvent(where, {
      step: 'review',
      strategy: 'panel',
      attempts: reviews.map(({ member, outcome: each }) =>
        entry(member, each, each.status === 'ran'),
      ),
      ...(skippedReviews[0] && {
        skipped: { attempts: skippedReviews.length, reason: skippedReviews[0] },
      }),
      findings,
    }),
    ...(refuters.length === 0 && !review.skipped
      ? []
      : [
          attemptResultEvent(where, {
            step: 'refute',
            strategy: 'panel',
            attempts: refuters.map(({ member, outcome: each }) =>
              entry(member, each, (each.unverified ?? 0) === 0),
            ),
            ...(review.skipped && { skipped: review.skipped }),
            findings,
          }),
        ]),
  ];
}

function entry(index: number, outcome: ReviewOutcome, passed: boolean) {
  const detail =
    outcome.error ?? (outcome.unverified ? `${outcome.unverified} unverified` : undefined);
  return {
    index,
    agent: outcome.reviewer,
    status: passed ? ('passed' as const) : ('failed' as const),
    ...(detail && { detail }),
  };
}
