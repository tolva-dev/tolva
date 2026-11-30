import {
  eventVersions,
  matchesQuery,
  type EventDraft,
  type EventReader,
  type RunEvent,
} from '@tolva/core';
import { ulid } from './ulid.ts';

/** Where a command's events go; the daemon passes the run log, a plain run passes nothing. */
export type EventSink = (event: RunEvent) => void;

/** What a command records events through; every event carries the command's run id. */
export interface EventRecorder {
  run: string;
  record(draft: EventDraft): void;
  /**
   * Reads earlier events, for counters such as rate limits and budgets: the run log when one is
   * attached, else only what this command recorded itself.
   */
  query: EventReader;
}

export function eventRecorder(
  sink: EventSink | undefined,
  run: string = ulid(),
  clock: () => Date = () => new Date(),
  reader?: EventReader,
): EventRecorder {
  const recorded: RunEvent[] = [];
  const stamp = (draft: EventDraft): RunEvent =>
    ({
      ...draft,
      id: ulid(),
      run,
      at: clock().toISOString(),
      v: eventVersions[draft.kind],
    }) as RunEvent;
  return {
    run,
    record: (draft) => {
      const event = stamp(draft);
      recorded.unshift(event);
      sink?.(event);
    },
    query: reader ?? memoryReader(recorded),
  };
}

/** Reads from events held in memory, newest first, as the run log would. */
export function memoryReader(events: readonly RunEvent[]): EventReader {
  return (query) =>
    events.filter((event) => matchesQuery(event, query)).slice(0, query.limit ?? events.length);
}

/** The commit a command's output envelope names, the version of its `command/run` event. */
export function envelopeCommit(envelope: unknown): string | null {
  const commit = (envelope as { commit?: unknown } | null)?.commit;
  return typeof commit === 'string' ? commit : null;
}

/** A sink that reports a failed write instead of failing the command that recorded it. */
export function guardedSink(sink: EventSink, report: (message: string) => void): EventSink {
  return (event) => {
    try {
      sink(event);
    } catch (error) {
      report(`run log: ${event.kind} not recorded: ${String(error)}`);
    }
  };
}
