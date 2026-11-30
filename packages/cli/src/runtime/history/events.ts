import { eventVersions, type EventDraft, type RunEvent } from '@tolva/core';
import { ulid } from './ulid.ts';

/** Where a command's events go; the daemon passes the run log, a plain run passes nothing. */
export type EventSink = (event: RunEvent) => void;

/** What a command records events through; every event carries the command's run id. */
export interface EventRecorder {
  run: string;
  record(draft: EventDraft): void;
}

export function eventRecorder(
  sink: EventSink | undefined,
  run: string = ulid(),
  clock: () => Date = () => new Date(),
): EventRecorder {
  return {
    run,
    record: (draft) =>
      sink?.({
        ...draft,
        id: ulid(),
        run,
        at: clock().toISOString(),
        v: eventVersions[draft.kind],
      }),
  };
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
