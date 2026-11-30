import type { EventDraft, RunEvent } from '../events/run-event.ts';

let counter = 0;

/** A recorded event from a draft, stamped at `at`. */
export function stamped(draft: EventDraft, at = '2026-11-20T00:00:00.000Z'): RunEvent {
  counter += 1;
  return { ...draft, id: `e${counter}`, run: 'r', at, v: 1 } as RunEvent;
}

export const pullSubject = (number: number) => ({ kind: 'pull' as const, number });

/** An applied `pull-open` write of stage:improve that opened `number` for `rule`. */
export function opened(repo: string, number: number, rule: string, at?: string): RunEvent {
  const payload = {
    kind: 'pull-open',
    as: 'tolva' as const,
    expected: {},
    outcome: 'applied' as const,
    number,
    payload: { branch: `tolva/improve/${rule}`, improve: { rule, fingerprints: [] } },
    source: { command: 'stage:improve' },
  };
  return stamped(
    { repo, subject: { kind: 'repository' }, version: null, kind: 'write', payload },
    at,
  );
}

export function outcome(
  repo: string,
  number: number,
  payload: Extract<EventDraft, { kind: 'pull/outcome' }>['payload'],
): RunEvent {
  return stamped({
    repo,
    subject: pullSubject(number),
    version: null,
    kind: 'pull/outcome',
    payload,
  });
}
