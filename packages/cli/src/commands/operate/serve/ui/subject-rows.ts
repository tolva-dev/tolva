import type { RunEvent } from '@tolva/core';
import { ofKind } from './pull-model.ts';

/** One pull request or issue tolva worked on, with where it stands. */
export interface SubjectRow {
  repo: string;
  kind: 'pull' | 'issue';
  number: number;
  /** `open` until the forge records an outcome: merged, closed, or reverted. */
  state: string;
  verdict: string | undefined;
  lastCommand: string;
  lastCode: number;
  runs: number;
  lastAt: string;
}

/** Every pull request and issue a command ran on, most recently worked first. */
export function subjectRows(events: readonly RunEvent[]): SubjectRow[] {
  const runs = ofKind(events, 'command/run');
  const groups = Map.groupBy(runs.filter(numbered), keyOf);
  const outcome = newestBy(ofKind(events, 'pull/outcome'), (event) => event.payload.outcome);
  const verdict = newestBy(ofKind(events, 'verdict'), (event) => event.payload.verdict);
  return [...groups.entries()].map(([key, own]) => {
    const [newest] = own as [(typeof own)[number]];
    const subject = newest.subject as { kind: 'pull' | 'issue'; number: number };
    return {
      repo: newest.repo,
      kind: subject.kind,
      number: subject.number,
      state: outcome.get(key) ?? 'open',
      verdict: verdict.get(key),
      lastCommand: newest.payload.command,
      lastCode: newest.payload.code,
      runs: own.length,
      lastAt: newest.at,
    };
  });
}

function numbered(event: RunEvent): boolean {
  return event.subject.kind === 'pull' || event.subject.kind === 'issue';
}

function keyOf(event: RunEvent): string {
  const number = 'number' in event.subject ? event.subject.number : 0;
  return `${event.repo} ${event.subject.kind}/${number}`;
}

/** The newest event's word per subject, from events listed newest first. */
function newestBy<E extends RunEvent>(
  events: E[],
  word: (event: E) => string,
): Map<string, string> {
  return events.reduce((map, event) => {
    const key = keyOf(event);
    return map.has(key) ? map : map.set(key, word(event));
  }, new Map<string, string>());
}
