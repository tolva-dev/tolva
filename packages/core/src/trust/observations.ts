import type { RunEvent } from '../events/run-event.ts';
import type { Origin } from '../flow/change.ts';

/** What one event says happened to one pull request, for counting. */
export type Fact =
  'opened' | 'merged' | 'closed' | 'reverted' | 'judged' | 'asked' | 'accepted' | 'rejected';

export interface Observation {
  repo: string;
  pull: number;
  fact: Fact;
}

/** Who sent a pull request and, for Improve, the rule it fixed. */
export interface PullSource {
  origin: Origin;
  rule?: string | undefined;
}

/** The facts the events in the window state, each about one pull request. */
export function observationsOf(events: readonly RunEvent[], since: string): Observation[] {
  return events.flatMap((event) => {
    const pull = event.subject.kind === 'pull' ? event.subject.number : numberOpened(event);
    const fact = factOf(event, since);
    return pull === undefined || fact === undefined ? [] : [{ repo: event.repo, pull, fact }];
  });
}

/** Each pull request's source, from what its outcomes, its opening, and its verdicts record. */
export function sourcesOf(events: readonly RunEvent[]): Map<string, PullSource> {
  const sources = events.flatMap((event) => {
    const source = sourceOf(event);
    const pull = event.subject.number ?? numberOpened(event);
    return source && pull !== undefined ? [[pullKey(event.repo, pull), source] as const] : [];
  });
  return sources.reduce(
    (map, [key, source]) => (map.get(key)?.rule ? map : map.set(key, source)),
    new Map<string, PullSource>(),
  );
}

export function pullKey(repo: string, pull: number): string {
  return `${repo}#${pull}`;
}

function factOf(event: RunEvent, since: string): Fact | undefined {
  if (event.kind === 'pull/outcome')
    return event.payload.at >= since ? event.payload.outcome : undefined;
  if (event.at < since) return undefined;
  if (event.kind === 'verdict') return 'judged';
  if (event.kind === 'decision/asked' && event.payload.topic === 'verdict') return 'asked';
  if (event.kind === 'decision/answered') return answerOf(event.payload);
  return numberOpened(event) === undefined ? undefined : 'opened';
}

function answerOf(answer: { topic: string; verb: string; valid: boolean }): Fact | undefined {
  if (answer.topic !== 'verdict' || !answer.valid) return undefined;
  return answer.verb === 'reject' ? 'rejected' : 'accepted';
}

function sourceOf(event: RunEvent): PullSource | undefined {
  if (event.kind === 'pull/outcome')
    return { origin: event.payload.origin, rule: event.payload.rule };
  if (event.kind === 'verdict' && event.payload.origin) return { origin: event.payload.origin };
  const rule = improveRule(event);
  return rule === undefined ? undefined : { origin: 'improve', rule };
}

/** The pull request an applied Improve `pull-open` write opened. */
function numberOpened(event: RunEvent): number | undefined {
  if (event.kind !== 'write' || improveRule(event) === undefined) return undefined;
  return event.payload.outcome === 'applied' ? event.payload.number : undefined;
}

function improveRule(event: RunEvent): string | undefined {
  if (event.kind !== 'write' || event.payload.kind !== 'pull-open') return undefined;
  const improve = event.payload.payload.improve as { rule?: unknown } | undefined;
  return typeof improve?.rule === 'string' ? improve.rule : undefined;
}
