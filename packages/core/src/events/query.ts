import { subjectText } from '../decisions/decisions.ts';
import type { EventKind } from './event-payloads.ts';
import type { RunEvent } from './run-event.ts';

/** Which run log events to read; every field given narrows the result. */
export interface EventQuery {
  repo?: string | undefined;
  kind?: EventKind | `${string}:${string}` | undefined;
  /** As text: `pull/154`, `issue/9`, or `repository`. */
  subject?: string | undefined;
  /** Events at or after this ISO time. */
  since?: string | undefined;
  /** Events of one command run. */
  run?: string | undefined;
  limit?: number | undefined;
}

/** Reads run log events, newest first. */
export type EventReader = (query: EventQuery) => RunEvent[];

/** Whether an event matches every field the query gives, for readers that filter in memory. */
export function matchesQuery(event: RunEvent, query: EventQuery): boolean {
  return (
    (query.repo === undefined || event.repo === query.repo) &&
    (query.kind === undefined || event.kind === query.kind) &&
    (query.subject === undefined || subjectText(event.subject) === query.subject) &&
    (query.since === undefined || event.at >= query.since) &&
    (query.run === undefined || event.run === query.run)
  );
}
