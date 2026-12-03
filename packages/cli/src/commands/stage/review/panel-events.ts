import type { Agent } from '@tolva/agents';
import type { EventDraft, IntentRules, ReviewOutcome } from '@tolva/core';
import { attemptStamped } from '../../../runtime/recipes/attempts/record.ts';
import { agentReportEvents, type ReviewScope } from './events.ts';
import type { PanelRefutation } from './panel-refute.ts';
import { askedOf } from './panel-reviews.ts';
import type { PanelReview } from './panel.ts';
import { panelResultEvents, type Member } from './panel-result.ts';
import type { CodeReviews } from './reviewers.ts';
import { usageOf } from './usage.ts';

/** The agent events of every review outcome; the own review of a panel as its members. */
export function reviewEvents(
  scope: ReviewScope,
  reviews: CodeReviews,
  rules: IntentRules,
): EventDraft[] {
  const external = agentReportEvents(scope, reviews.external, rules);
  if (reviews.panel) return [...panelEvents(scope, reviews.panel, rules), ...external];
  return [...agentReportEvents(scope, reviews.own ? [reviews.own] : [], rules), ...external];
}

/**
 * A panel review in the run log: each member's review, then each member's refutations, as their
 * own `agent/task` and `agent/report` events stamped with the member's index, and one
 * `attempt/result` per step saying how the panel ended.
 */
export function panelEvents(
  scope: ReviewScope,
  review: PanelReview,
  rules: IntentRules,
): EventDraft[] {
  const reviews = askedOf(review.reviews).map(({ member, asked }) => ({
    member,
    outcome: asked.ok ? memberOutcome(review.panel[member] as Agent, asked) : asked.outcome,
  }));
  const refuters = refuterOutcomes(review.panel, review.refutations);
  const members = [...reviews, ...refuters].flatMap(({ member, outcome }) =>
    agentReportEvents(scope, [outcome], rules).map((event) => attemptStamped(event, member)),
  );
  return [...members, ...panelResultEvents(scope, review, reviews, refuters)];
}

function memberOutcome(
  agent: Agent,
  {
    report,
    call,
  }: {
    report: NonNullable<ReviewOutcome['reports']>[number];
    call: NonNullable<ReviewOutcome['calls']>[number];
  },
): ReviewOutcome {
  const usage = usageOf([report.run]);
  return {
    status: 'ran',
    reviewer: agent.name,
    refuter: agent.name,
    findings: [],
    refuted: 0,
    usage,
    reports: [report],
    calls: [call],
  };
}

function refuterOutcomes(
  panel: readonly Agent[],
  refutations: readonly PanelRefutation[],
): Member[] {
  const members = [...new Set(refutations.map((each) => each.member))].sort((a, b) => a - b);
  return members.map((member) => {
    const own = refutations.filter((each) => each.member === member).map((each) => each.refutation);
    const name = panel[member]?.name ?? 'unknown';
    return {
      member,
      outcome: {
        status: 'ran',
        reviewer: name,
        refuter: name,
        findings: [],
        refuted: own.filter((each) => each.verdict === 'refuted').length,
        unverified: own.filter((each) => each.verdict === 'unverified').length,
        usage: usageOf(own.flatMap((each) => each.runs)),
        reports: own.flatMap((each) => each.report ?? []),
        calls: own.flatMap((each) => each.calls),
      },
    };
  });
}
