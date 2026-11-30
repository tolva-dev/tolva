import type { EventPayload } from '../events/event-payloads.ts';
import type { RunEvent } from '../events/run-event.ts';

/** A decision the run log says was asked and not resolved since. */
export interface PendingDecision {
  id: string;
  repo: string;
  topic: string;
  /** The decision's subject as text: `pull/154`, `indicator/coverage/line`. */
  about: string;
  /** Where people answer, and the number `stage:decide` takes. */
  where: string;
  number: number;
  question: string;
  options: string[];
  default: EventPayload<'decision/asked'>['default'];
  /** The version it was asked for: a head for a verdict. */
  version: string | null;
  askedAt: string;
}

type Asked = Extract<RunEvent, { kind: 'decision/asked' }>;

/**
 * The decisions asked in these run log events and not resolved after their latest asking, newest
 * first, one per decision id and repository; a decision whose `where` names no number is left out.
 */
export function pendingDecisions(events: readonly RunEvent[]): PendingDecision[] {
  const resolved = latestAt(events.filter((event) => event.kind === 'decision/resolved'));
  const asked = latestAsked(
    events.filter((event): event is Asked => event.kind === 'decision/asked'),
  );
  return asked
    .filter((event) => (resolved.get(keyOf(event)) ?? '') < event.at)
    .flatMap(pendingOf)
    .sort((a, b) => b.askedAt.localeCompare(a.askedAt));
}

function pendingOf(event: Asked): PendingDecision[] {
  const { where, ...asked } = event.payload;
  const number = Number(/^(?:issue|pull)\/(\d+)$/.exec(where)?.[1]);
  if (!Number.isInteger(number) || number <= 0) return [];
  const { repo, version, at } = event;
  return [{ ...asked, repo, where, number, version, askedAt: at }];
}

function latestAsked(events: readonly Asked[]): Asked[] {
  const latest = events.reduce(
    (byKey, event) =>
      event.at >= (byKey.get(keyOf(event))?.at ?? '') ? byKey.set(keyOf(event), event) : byKey,
    new Map<string, Asked>(),
  );
  return [...latest.values()];
}

function latestAt(events: readonly RunEvent[]): Map<string, string> {
  return events.reduce(
    (byKey, event) =>
      event.at > (byKey.get(keyOf(event)) ?? '') ? byKey.set(keyOf(event), event.at) : byKey,
    new Map<string, string>(),
  );
}

function keyOf(event: RunEvent): string {
  const { id } = event.payload as { id?: string };
  return `${event.repo} ${id ?? ''}`;
}
