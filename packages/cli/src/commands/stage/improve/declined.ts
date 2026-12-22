import {
  repositorySubject,
  type EventDraft,
  type EventPayload,
  type EventReader,
  type RunEvent,
} from '@tolva/core';
import type { FixOutcome } from './agent-fix.ts';
import type { Candidate } from './select.ts';
import { splitting } from './split.ts';

export type Declined = EventPayload<'improve/declined'>;

/** One fingerprint of a rule Improve leaves alone for now. */
export interface Cooling {
  rule: string;
  fingerprint: string;
}

/**
 * The `improve/declined` event of a candidate whose fix agent declined it or was blocked, at the
 * commit the fix started from; nothing for any other outcome.
 */
export function declinedEvents(
  repo: string,
  version: string,
  candidate: Candidate,
  fixed: FixOutcome,
): EventDraft[] {
  if (fixed.ok || (fixed.outcome !== 'declined' && fixed.outcome !== 'blocked')) return [];
  const payload: Declined = {
    rule: candidate.rule,
    fingerprints: candidate.signals.map((signal) => signal.fingerprint),
    outcome: fixed.outcome,
    reason: fixed.detail,
    ...(fixed.suppress && fixed.suppress.length > 0 && { suppress: fixed.suppress }),
  };
  return [{ repo, subject: repositorySubject, version, kind: 'improve/declined', payload }];
}

/** The candidates' fix agents declined or were blocked on since `since`, newest first. */
export function declinedSince(query: EventReader, repo: string, since: string): Declined[] {
  return query({ repo, kind: 'improve/declined', since }).flatMap(payloadOf);
}

/**
 * The fingerprints of the candidates declined, blocked, or closed within the cool-down, except an
 * oversized one Improve splits instead.
 */
export function coolingDown(declined: readonly Declined[]): Cooling[] {
  return declined
    .filter((each) => !splitting(each))
    .flatMap(({ rule, fingerprints }) =>
      fingerprints.map((fingerprint) => ({ rule, fingerprint })),
    );
}

function payloadOf(event: RunEvent): Declined[] {
  return event.kind === 'improve/declined' ? [event.payload] : [];
}
