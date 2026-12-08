import {
  parseImproveMarker,
  repositorySubject,
  type EventDraft,
  type EventPayload,
} from '@tolva/core';
import type { PullRequestDetails } from '@tolva/forge';

/** The comment Land leaves on a change it closes because `tolva/verify` rejected it. */
export function closeComment(pull: PullRequestDetails, reason: string): string {
  const items = reason
    .split('; ')
    .filter(Boolean)
    .map((each) => `- ${each}`);
  return [
    `tolva closes this pull request: \`tolva/verify\` rejected head ${pull.headSha.slice(0, 7)} because the change does not do what it set out to fix.`,
    ...(items.length > 0 ? ['', ...items] : []),
    '',
    'Improve leaves these signals alone for its cool-down (`improve.cooldownDays`), and Learn takes the outcome as a lesson. See the `tolva/verify` report for the details.',
  ].join('\n');
}

/**
 * The `improve/declined` event of an Improve change Land closed, at the base it was proposed on:
 * Improve cools its signals down and Learn reads why. Nothing for a change without the marker.
 */
export function rejectedEvents(
  repo: string,
  pull: PullRequestDetails,
  reason: string,
): EventDraft[] {
  const marker = parseImproveMarker(pull.body);
  if (!marker) return [];
  const payload: EventPayload<'improve/declined'> = {
    ...marker,
    outcome: 'rejected',
    reason: reason || 'tolva/verify rejected it',
    pull: pull.number,
  };
  return [
    { repo, subject: repositorySubject, version: pull.baseSha, kind: 'improve/declined', payload },
  ];
}
