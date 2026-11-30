import type { EventKindSpec } from '@tolva/plugin';
import { z } from 'zod';
import { eventPayloads, type EventKind, type EventPayload } from './event-payloads.ts';
import { subject, type Subject } from './subjects.ts';

/** The schema of the run log as a whole; a payload change bumps `v` of its kind only. */
export const runLogSchema = 'tolva.run-log/v1';

interface Envelope {
  repo: string;
  subject: Subject;
  /** A head SHA, a revision, or a commit; `null` when nothing binds it. */
  version: string | null;
}

/** What a command says happened; the recorder adds the id, the run, the time, and `v`. */
export type EventDraft = {
  [K in EventKind]: Envelope & { kind: K; payload: EventPayload<K> };
}[EventKind];

/** An event of a kind a plugin registered (`<plugin>:<kind>`), checked against its schema. */
export type PluginEventDraft = Envelope & { kind: `${string}:${string}`; payload: unknown };

export type RunEvent = EventDraft & Stamp;
export type PluginRunEvent = PluginEventDraft & Stamp;

interface Stamp {
  id: string;
  run: string;
  at: string;
  v: number;
}

const envelope = z.object({
  id: z.string().min(1),
  run: z.string().min(1),
  at: z.iso.datetime({ offset: true }),
  repo: z.string().min(1),
  subject,
  version: z.string().nullable(),
  kind: z.string().min(1),
  v: z.int().positive(),
  payload: z.unknown(),
});

/** Validates the envelope and the payload of its kind; throws on anything else. */
export function parseRunEvent(value: unknown): RunEvent;
export function parseRunEvent(
  value: unknown,
  plugins: readonly EventKindSpec[],
): RunEvent | PluginRunEvent;
export function parseRunEvent(
  value: unknown,
  plugins: readonly EventKindSpec[] = [],
): RunEvent | PluginRunEvent {
  const event = envelope.parse(value);
  const payload = payloadSchema(event.kind, plugins).parse(event.payload);
  return { ...event, payload } as RunEvent | PluginRunEvent;
}

function payloadSchema(kind: string, plugins: readonly EventKindSpec[]) {
  if (Object.hasOwn(eventPayloads, kind)) return eventPayloads[kind as EventKind];
  const registered = kind.includes(':') && plugins.find((spec) => spec.id === kind);
  if (!registered) throw new Error(`unknown run log event kind: ${kind}`);
  return registered.payload;
}
