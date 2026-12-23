import {
  parseImproveMarker,
  repositorySubject,
  type Action,
  type EventDraft,
  type EventPayload,
} from '@tolva/core';
import type { PullRequestDetails } from '@tolva/forge';
import type { CloseOutcome } from './owned-step.ts';

/** Why Land closes tolva's own change: the outcome and the reason it gives. */
export interface Closed {
  outcome: CloseOutcome;
  reason: string;
}

const outcomes: readonly string[] = ['rejected', 'oversized', 'undecided', 'unjustified'];

/** Why a `close` action closes the change, from its payload. */
export function closedBy(action: Action): Closed {
  const outcome = action.payload?.close ?? '';
  return {
    outcome: outcomes.includes(outcome) ? (outcome as CloseOutcome) : 'rejected',
    reason: action.payload?.rejection ?? '',
  };
}

/** The comment Land leaves on tolva's own change it closes, saying why and what comes next. */
export function closeComment(pull: PullRequestDetails, { outcome, reason }: Closed): string {
  const head = pull.headSha.slice(0, 7);
  const items = reason
    .split('; ')
    .filter(Boolean)
    .map((each) => `- ${each}`);
  const why = outcome === 'rejected' ? items : [`- ${reason}`];
  const next = parseImproveMarker(pull.body) ? [afterwards[outcome]] : [];
  return [
    `tolva closes this pull request: ${headlines[outcome].replace('{head}', head)}`,
    ...(reason ? ['', ...why] : []),
    '',
    ...next,
    'See the `tolva/verify` report for the details.',
  ].join('\n');
}

const headlines: Record<CloseOutcome, string> = {
  rejected:
    '`tolva/verify` rejected head {head} because the change does not do what it set out to fix.',
  oversized: 'head {head} is over the diff budget, so it is settled by policy, not by a person.',
  undecided: 'the decision on head {head} stayed open past `owned.decideAfter`.',
  unjustified:
    'the `judge-tradeoff` answer Verify recorded for head {head} says its intent does not justify the trade-off.',
};

const cooldown =
  'Improve leaves these signals alone for its cool-down (`improve.cooldownDays`), and Learn takes the outcome as a lesson.';

const afterwards: Record<CloseOutcome, string> = {
  rejected: cooldown,
  oversized:
    'Improve proposes the same fix again with fewer signals per pull request on its next pass; the cool-down does not hold the split back.',
  undecided: cooldown,
  unjustified: cooldown,
};

/**
 * The `improve/declined` event of an Improve change Land closed, at the base it was proposed on:
 * Improve cools its signals down (or splits an oversized one) and Learn reads why. Nothing for a
 * change without the marker.
 */
export function closedEvents(repo: string, pull: PullRequestDetails, closed: Closed): EventDraft[] {
  const marker = parseImproveMarker(pull.body);
  if (!marker) return [];
  const payload: EventPayload<'improve/declined'> = {
    ...marker,
    outcome: closed.outcome,
    reason: closed.reason || 'tolva/verify rejected it',
    pull: pull.number,
  };
  return [
    { repo, subject: repositorySubject, version: pull.baseSha, kind: 'improve/declined', payload },
  ];
}
