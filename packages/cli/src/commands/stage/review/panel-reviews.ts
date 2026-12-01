import type { Agent, AgentReport } from '@tolva/agents';
import type { AgentCall, ModelFinding, ReviewOutcome, ReviewUsage, Spent } from '@tolva/core';
import { candidatesOf, type Asked } from './review.ts';
import { usageOf } from './usage.ts';

/** One member's review, in panel order; `skipped` when the budget stopped it. */
export type PanelReviewed = { member: number; asked: Asked } | { member: number; skipped: string };

type AskedReview = { member: number; asked: Asked };

/** The reviews that were asked, whatever their outcome. */
export function askedOf(reviews: readonly PanelReviewed[]): AskedReview[] {
  return reviews.flatMap((each) => ('asked' in each ? [each] : []));
}

/** The findings each member reported, in panel order; none for a member whose review failed. */
export function candidateLists(reviews: readonly PanelReviewed[], size: number): ModelFinding[][] {
  const asked = askedOf(reviews);
  return Array.from({ length: size }, (_, member) => {
    const review = asked.find((each) => each.member === member)?.asked;
    return review?.ok ? candidatesOf(review.report) : [];
  });
}

/** Every report behind the reviews: the reviewers' own, and those of the unavailable ones. */
export function reportsOf(reviews: readonly PanelReviewed[]): AgentReport[] {
  return askedOf(reviews).flatMap(({ asked }) =>
    asked.ok ? [asked.report] : (asked.outcome.reports ?? []),
  );
}

export function callsOf(reviews: readonly PanelReviewed[]): AgentCall[] {
  return askedOf(reviews).flatMap(({ asked }) =>
    asked.ok ? [asked.call] : (asked.outcome.calls ?? []),
  );
}

/** What each asked review cost, its runner failures included. */
export function usagesOf(reviews: readonly PanelReviewed[]): ReviewUsage[] {
  return askedOf(reviews).map(({ asked }) =>
    asked.ok ? usageOf([asked.report.run]) : (asked.outcome.usage ?? usageOf([])),
  );
}

/** The outcome when no member's review ran: the first failure, with every call behind it. */
export function unavailable(reviews: readonly PanelReviewed[]): ReviewOutcome {
  const failed = askedOf(reviews).flatMap(({ asked }) => (asked.ok ? [] : [asked.outcome]));
  const usage = sumUsage(usagesOf(reviews));
  const first = failed[0] as ReviewOutcome;
  return { ...first, usage, reports: reportsOf(reviews), calls: callsOf(reviews) };
}

export function spentOf(usages: readonly ReviewUsage[]): Spent {
  return usages.reduce<Spent>(
    (sum, usage) => ({
      calls: sum.calls + usage.calls,
      costUsd: sum.costUsd + usage.costUsd,
    }),
    { calls: 0, costUsd: 0 },
  );
}

export function plus(a: Spent, b: Spent): Spent {
  return { calls: a.calls + b.calls, costUsd: a.costUsd + b.costUsd };
}

export function sumUsage(usages: readonly ReviewUsage[]): ReviewUsage {
  return usages.reduce<ReviewUsage>(
    (total, usage) => ({
      calls: total.calls + usage.calls,
      inputTokens: total.inputTokens + usage.inputTokens,
      outputTokens: total.outputTokens + usage.outputTokens,
      costUsd: total.costUsd + usage.costUsd,
    }),
    { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 },
  );
}

export function namesOf(panel: readonly Agent[], members: readonly number[]): string {
  return members.map((member) => panel[member]?.name).join(', ');
}
