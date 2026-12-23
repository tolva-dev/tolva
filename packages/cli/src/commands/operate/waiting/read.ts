import type { RunEvent } from '@tolva/core';
import type { EventFilter } from '@tolva/runtime/history/run-log.ts';
import { waitingPulls, type WaitingPull } from './waiting.ts';

/** The stage commands whose newest results say what waits, and the events read of each. */
export const waitingReads = [
  { kind: 'command/run', command: 'stage:land', limit: 3000 },
  { kind: 'command/run', command: 'stage:review', limit: 2000 },
  { kind: 'command/run', command: 'stage:revise', limit: 1000 },
  { kind: 'pull/outcome', limit: 2000 },
] as const satisfies readonly EventFilter[];

/** What waits for a person, read from the run log. */
export function readWaiting(
  query: (filter: EventFilter) => RunEvent[],
  now: Date,
  repo?: string,
): WaitingPull[] {
  return waitingPulls(
    waitingReads.flatMap((read) => query({ ...read, repo })),
    now,
  );
}
