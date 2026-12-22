import type { RunEvent } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { envelopeCommit, eventRecorder, guardedSink } from './events.ts';
import { ulid } from './ulid.ts';

const draft = {
  repo: 'o/r',
  subject: { kind: 'pull' as const, number: 3 },
  version: 'h1',
  kind: 'verdict' as const,
  payload: { status: 'tolva/verify', verdict: 'pass' as const, findings: {} },
};

describe('ulid', () => {
  it('encodes the time first, so ids sort by time', () => {
    expect(ulid(0, new Uint8Array(10))).toBe('00000000000000000000000000');
    expect(ulid(1_469_918_176_385, new Uint8Array(10).fill(255))).toBe(
      '01ARYZ6S41ZZZZZZZZZZZZZZZZ',
    );
    expect(ulid(1) < ulid(2)).toBe(true);
    expect(ulid()).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
  });
});

describe('eventRecorder', () => {
  it('stamps every event with an id, the run, the time, and its kind version', () => {
    const events: RunEvent[] = [];
    const recorder = eventRecorder(
      (event) => events.push(event),
      'RUN',
      () => new Date(0),
    );
    recorder.record(draft);
    recorder.record(draft);
    expect(events[0]).toEqual({
      ...draft,
      id: expect.any(String),
      run: 'RUN',
      at: '1970-01-01T00:00:00.000Z',
      v: 1,
    });
    expect(events[0]?.id).not.toBe(events[1]?.id);
    expect(recorder.run).toBe('RUN');
  });

  it('records nothing without a sink', () => {
    expect(() => eventRecorder(undefined).record(draft)).not.toThrow();
  });

  it('reads back only what it recorded itself, newest first, without a run log', () => {
    const recorder = eventRecorder(undefined, 'RUN', () => new Date(0));
    recorder.record(draft);
    recorder.record({ ...draft, version: 'h2' });
    recorder.record({ ...draft, repo: 'o/other' });
    expect(recorder.query({ repo: 'o/r' }).map((event) => event.version)).toEqual(['h2', 'h1']);
    expect(recorder.query({ repo: 'o/r', limit: 1 })).toHaveLength(1);
    expect(recorder.query({ run: 'OTHER' })).toEqual([]);
  });

  it('reads from the run log when one is attached', () => {
    const logged: RunEvent[] = [];
    const recorder = eventRecorder(
      (event) => logged.push(event),
      'RUN',
      undefined,
      () => logged,
    );
    recorder.record(draft);
    expect(recorder.query({})).toBe(logged);
  });

  it('reports a failed write instead of throwing', () => {
    const reported: string[] = [];
    const sink = guardedSink(
      () => {
        throw new Error('disk full');
      },
      (message) => reported.push(message),
    );
    eventRecorder(sink).record(draft);
    expect(reported).toEqual(['run log: verdict not recorded: Error: disk full']);
  });
});

describe('envelopeCommit', () => {
  it.each([
    [{ commit: 'c1' }, 'c1'],
    [{ commit: 1 }, null],
    ['raw', null],
    [null, null],
  ])('reads %j', (envelope, expected) => {
    expect(envelopeCommit(envelope)).toBe(expected);
  });
});
