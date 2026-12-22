import type { Action } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { reconcileOnce } from './reconcile.ts';

interface PullState {
  head: string;
  base: string;
  held?: string;
}

const merge = (state: PullState): Action => ({
  kind: 'merge',
  subject: '#5',
  expected: { head: state.head, base: state.base },
  reason: 'verified',
});

function pass(states: PullState[], extra: { dryRun?: boolean } = {}) {
  const reads = [...states];
  const last = states.at(-1) ?? { head: '', base: '' };
  const apply = vi.fn(async () => 'merged');
  const records: unknown[] = [];
  return {
    apply,
    records,
    run: () =>
      reconcileOnce({
        read: async () => reads.shift() ?? last,
        decide: (snapshot) => ({ action: merge(snapshot) }),
        apply,
        record: (entry) => records.push(entry),
        now: () => new Date('2026-12-01T00:00:00Z'),
        ...extra,
      }),
  };
}

describe('reconcileOnce', () => {
  it('applies the decided action when the world has not moved, and records it', async () => {
    const p = pass([
      { head: 'h1', base: 'b1' },
      { head: 'h1', base: 'b1' },
    ]);
    expect(await p.run()).toMatchObject({
      outcome: 'applied',
      result: 'merged',
      action: { kind: 'merge' },
    });
    expect(p.records).toHaveLength(1);
  });

  it('drops the action when the head moves between deciding and applying', async () => {
    const p = pass([
      { head: 'h1', base: 'b1' },
      { head: 'h2', base: 'b1' },
    ]);
    expect(await p.run()).toMatchObject({ outcome: 'stale', reason: 'head moved to h2' });
    expect(p.apply).not.toHaveBeenCalled();
  });

  it('plans on --dry-run through a writer that performs nothing, and does nothing while held', async () => {
    const dry = pass([{ head: 'h1', base: 'b1' }], { dryRun: true });
    expect(await dry.run()).toMatchObject({ outcome: 'planned', result: 'merged' });
    const held = pass([{ head: 'h1', base: 'b1', held: 'held by #3' }]);
    expect(await held.run()).toMatchObject({ outcome: 'none', reason: 'held: held by #3' });
    expect(held.apply).not.toHaveBeenCalled();
  });
});
