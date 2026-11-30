import { z } from 'zod';
import { eventKinds, eventPayloads, type EventKind, type EventPayload } from './event-payloads.ts';
import { subject, type Subject } from './subjects.ts';

/** The schema of the run log as a whole; a payload change bumps `v` of its kind only. */
export const runLogSchema = 'tolva.run-log/v1';

/** What a command says happened; the recorder adds the id, the run, the time, and `v`. */
export type EventDraft = {
  [K in EventKind]: {
    repo: string;
    subject: Subject;
    /** A head SHA, a revision, or a commit; `null` when nothing binds it. */
    version: string | null;
    kind: K;
    payload: EventPayload<K>;
  };
}[EventKind];

export type RunEvent = EventDraft & { id: string; run: string; at: string; v: number };

const envelope = z.object({
  id: z.string().min(1),
  run: z.string().min(1),
  at: z.iso.datetime({ offset: true }),
  repo: z.string().min(1),
  subject,
  version: z.string().nullable(),
  kind: z.enum(eventKinds),
  v: z.int().positive(),
  payload: z.unknown(),
});

/** Validates the envelope and the payload of its kind; throws on anything else. */
export function parseRunEvent(value: unknown): RunEvent {
  const event = envelope.parse(value);
  return { ...event, payload: eventPayloads[event.kind].parse(event.payload) } as RunEvent;
}
