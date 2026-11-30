import type { RunEvent } from '../events/run-event.ts';
import type { Subject } from '../events/subjects.ts';

let sequence = 0;

/** A run log event of any kind, on `o/r` unless the overrides say otherwise. */
export function runEvent(
  kind: RunEvent['kind'],
  payload: Record<string, unknown>,
  overrides: { at?: string; subject?: Subject; version?: string | null; repo?: string } = {},
): RunEvent {
  sequence += 1;
  return {
    ...{ id: `e${sequence}`, run: 'r', v: 1, at: '2026-11-30T09:00:00.000Z', repo: 'o/r' },
    ...{ subject: { kind: 'pull', number: 7 }, version: 'h1', kind, payload },
    ...overrides,
  } as RunEvent;
}

/** A `decision/asked` on pull 7 for the verdict topic. */
export function asked(id: string, overrides: Parameters<typeof runEvent>[2] = {}): RunEvent {
  return runEvent(
    'decision/asked',
    {
      ...{ id, topic: 'verdict', about: 'pull/7', question: 'Accept 2,428 changed lines?' },
      ...{ options: ['accept', 'reject'], default: { verb: 'wait' }, where: 'pull/7' },
    },
    overrides,
  );
}

/** A `write` event with the given write kind, outcome, rendered payload, and source command. */
export function written(
  kind: string,
  payload: Record<string, unknown>,
  extra: Record<string, unknown> = {},
  overrides: Parameters<typeof runEvent>[2] = {},
): RunEvent {
  return runEvent(
    'write',
    {
      ...{ kind, as: 'tolva', expected: {}, outcome: 'applied', payload },
      ...{ source: { command: 'stage:land' }, ...extra },
    },
    overrides,
  );
}

/** A `notification` event for a key and channel. */
export function notified(
  key: string,
  outcome: 'sent' | 'failed',
  overrides: Parameters<typeof runEvent>[2] & { digest?: boolean; channel?: string } = {},
): RunEvent {
  const { digest, channel = 'ops', ...rest } = overrides;
  const payload = { key, reason: 'decision', channel, notifier: 'webhook', outcome };
  return runEvent('notification', { ...payload, ...(digest && { digest }) }, rest);
}
