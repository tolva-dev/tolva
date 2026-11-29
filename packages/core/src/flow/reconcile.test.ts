import { describe, expect, it } from 'vitest';
import { digestOf, holdGate, staleness, type Action } from './reconcile.ts';

const merge: Action = {
  kind: 'merge',
  subject: '#5',
  expected: { head: 'h1', base: 'b1' },
  reason: 'verified',
};

describe('reconcile core', () => {
  it('drops actions whose expected facts moved', () => {
    expect(staleness(merge, { head: 'h1', base: 'b1' })).toBeUndefined();
    expect(staleness(merge, { head: 'h2xxxxxx', base: 'b1' })).toBe('head moved to h2xxxxx');
    expect(staleness(merge, { head: 'h1', base: 'b2' })).toBe('base moved to b2');
    const label: Action = {
      kind: 'label',
      subject: '#5',
      expected: { labels: ['a', 'b'] },
      reason: 'r',
    };
    expect(staleness(label, { labels: ['b', 'a'] })).toBeUndefined();
    expect(staleness(label, { labels: ['a'] })).toBe('labels changed');
  });

  it('turns writes into nothing while held, except labels, comments, and the ledger', () => {
    expect(holdGate({ action: merge }, { held: 'held by #42' })).toEqual({
      action: undefined,
      reason: 'held: held by #42',
    });
    const comment = { ...merge, kind: 'comment' as const };
    expect(holdGate({ action: comment }, { held: 'held by #42' })).toEqual({ action: comment });
    expect(holdGate({ action: merge }, {})).toEqual({ action: merge });
  });

  it('digests snapshots independently of key order', () => {
    expect(digestOf({ a: 1, b: [1, { c: 2, d: 3 }] })).toBe(
      digestOf({ b: [1, { d: 3, c: 2 }], a: 1 }),
    );
    expect(digestOf({ a: 1 })).not.toBe(digestOf({ a: 2 }));
    expect(digestOf({ a: 1 })).toHaveLength(16);
  });
});
