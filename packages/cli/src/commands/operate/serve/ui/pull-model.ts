import type { EventKind, RunEvent } from '@tolva/core';

export type EventOf<K extends EventKind> = Extract<RunEvent, { kind: K }>;

/** The events of one kind, newest first as the run log lists them. */
export function ofKind<K extends EventKind>(events: readonly RunEvent[], kind: K): EventOf<K>[] {
  return events.filter((event): event is EventOf<K> => event.kind === kind);
}

/** The head the newest verdict judged, else the newest version anything recorded. */
export function latestHead(events: readonly RunEvent[]): string | undefined {
  const judged = ofKind(events, 'verdict')[0]?.version;
  return judged ?? events.find((event) => event.version !== null)?.version ?? undefined;
}

/** The newest verdict per status (`tolva/verify`, `tolva/review`) on `head`. */
export function verdictsOn(events: readonly RunEvent[], head: string | undefined) {
  const onHead = ofKind(events, 'verdict').filter((event) => event.version === head);
  const seen = new Set<string>();
  return onHead.filter(
    (event) => !seen.has(event.payload.status) && seen.add(event.payload.status),
  );
}

/** The findings recorded with the newest verdict of each status on `head`. */
export function findingsOn(events: readonly RunEvent[], head: string | undefined) {
  const runs = new Set(verdictsOn(events, head).map((event) => event.run));
  return ofKind(events, 'finding').filter((event) => event.version === head && runs.has(event.run));
}

/** The newest event of a kind on `head`, or the newest of any head when none is on it. */
export function newestOn<K extends EventKind>(events: readonly RunEvent[], kind: K, head?: string) {
  const all = ofKind(events, kind);
  return all.find((event) => event.version === head) ?? all[0];
}

/** Runtime results of the newest run on `head` that recorded any. */
export function runtimeOn(events: readonly RunEvent[], head: string | undefined) {
  const kinds: EventKind[] = ['claim/result', 'smoke/result', 'differential/result'];
  const results = events.filter((event) => kinds.includes(event.kind) && event.version === head);
  const run = results[0]?.run;
  return results.filter((event) => event.run === run) as EventOf<
    'claim/result' | 'smoke/result' | 'differential/result'
  >[];
}

export const effectOrder = ['reject', 'block', 'decide', 'inform'] as const;
