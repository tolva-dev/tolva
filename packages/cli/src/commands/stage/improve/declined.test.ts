import { matchesQuery, type EventQuery, type RunEvent } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import type { FixOutcome } from './agent-fix.ts';
import { coolingDown, declinedEvents, declinedSince, type Declined } from './declined.ts';
import type { Candidate } from './select.ts';

const candidate = {
  rule: 'unused/file',
  signals: [{ fingerprint: 'f1' }, { fingerprint: 'f2' }],
} as Candidate;

const stopped = (
  outcome: 'declined' | 'blocked' | 'unfixed',
  suppress?: { fingerprint: string; reason: string }[],
): FixOutcome => ({
  ok: false,
  outcome,
  detail: `the agent ${outcome}`,
  ...(suppress && { suppress }),
});

describe('declinedEvents', () => {
  it.each([
    ['declined', stopped('declined'), 1],
    ['blocked', stopped('blocked'), 1],
    ['unfixed', stopped('unfixed'), 0],
    ['fixed', { ok: true, resolved: ['f1'], files: ['a'] } as FixOutcome, 0],
  ])('records a %s outcome %i times', (_name, fixed, count) => {
    expect(declinedEvents('o/r', 'c1', candidate, fixed)).toHaveLength(count);
  });

  it('records the rule, the fingerprints, the reason, and the suppressions asked for', () => {
    const suppress = [{ fingerprint: 'f1', reason: 'a fixture' }];
    const [event] = declinedEvents('o/r', 'c1', candidate, stopped('declined', suppress));
    expect(event).toEqual({
      repo: 'o/r',
      subject: { kind: 'repository' },
      version: 'c1',
      kind: 'improve/declined',
      payload: {
        rule: 'unused/file',
        fingerprints: ['f1', 'f2'],
        outcome: 'declined',
        reason: 'the agent declined',
        suppress,
      },
    });
  });
});

describe('coolingDown', () => {
  const event = (at: string, payload: Partial<Declined>): RunEvent => ({
    id: at,
    run: 'r',
    at,
    v: 1,
    repo: 'o/r',
    subject: { kind: 'repository' },
    version: 'c1',
    kind: 'improve/declined',
    payload: { rule: 'a/b', fingerprints: [], outcome: 'declined', reason: 'r', ...payload },
  });
  const events = [
    event('2026-11-01T00:00:00.000Z', { fingerprints: ['old'] }),
    event('2026-11-20T00:00:00.000Z', { rule: 'c/d', fingerprints: ['f1', 'f2'] }),
  ];
  const query = (q: EventQuery) => events.filter((each) => matchesQuery(each, q));

  it('lists the fingerprints declined or blocked since the cool-down began', () => {
    expect(coolingDown(declinedSince(query, 'o/r', '2026-11-10T00:00:00.000Z'))).toEqual([
      { rule: 'c/d', fingerprint: 'f1' },
      { rule: 'c/d', fingerprint: 'f2' },
    ]);
    expect(coolingDown(declinedSince(query, 'other/repo', '2026-11-10T00:00:00.000Z'))).toEqual([]);
  });

  it('cools an oversized close down only once it cannot be split further', () => {
    const oversized = (fingerprints: string[]) =>
      ({ rule: 'c/d', fingerprints, outcome: 'oversized', reason: 'r', pull: 533 }) as Declined;
    expect(coolingDown([oversized(['f1', 'f2'])])).toEqual([]);
    expect(coolingDown([oversized(['f1'])])).toEqual([{ rule: 'c/d', fingerprint: 'f1' }]);
  });
});
