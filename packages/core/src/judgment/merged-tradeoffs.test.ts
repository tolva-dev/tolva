import { describe, expect, it } from 'vitest';
import type { RunEvent } from '../events/run-event.ts';
import { mergedTradeoffs } from './merged-tradeoffs.ts';

const stamp = (at: string, pull: number) => ({
  ...{ id: `${at}-${pull}`, run: 'r', at, repo: 'o/a', v: 1 },
  subject: { kind: 'pull' as const, number: pull },
});

const merged = (pull: number, at: string, outcome = 'merged'): RunEvent =>
  ({
    ...stamp(at, pull),
    ...{ version: null, kind: 'pull/outcome' },
    payload: { outcome, origin: 'human', at, commit: `m${pull}` },
  }) as RunEvent;

const verified = (pull: number, at: string, net: number, head: string): RunEvent =>
  ({
    ...stamp(at, pull),
    ...{ version: head, kind: 'tradeoff/result' },
    payload: {
      ...{ status: 'success', net, class: net > 0 ? 'improved' : 'worse', band: 0.5 },
      ...{ change: [], offsets: [], requirements: [], lowered: [] },
      deltas: [
        {
          id: 'a',
          aspect: 'maintainability',
          unit: 'u',
          base: 1,
          head: 2,
          delta: 1,
          scale: 1,
          weight: 'normal',
          score: net,
        },
        {
          id: 'b',
          aspect: 'security',
          unit: 'u',
          base: null,
          head: 2,
          delta: null,
          scale: 1,
          weight: 'normal',
          score: null,
        },
      ],
    },
  }) as RunEvent;

const events = [
  merged(1, '2026-11-01T00:00:00Z'),
  verified(1, '2026-10-31T00:00:00Z', -1, 'old'),
  verified(1, '2026-10-31T12:00:00Z', 2, 'h1'),
  merged(2, '2026-11-03T00:00:00Z'),
  verified(2, '2026-11-02T00:00:00Z', -0.75, 'h2'),
  merged(3, '2026-11-04T00:00:00Z'),
  merged(4, '2026-11-05T00:00:00Z', 'closed'),
  verified(4, '2026-11-04T00:00:00Z', 1, 'h4'),
];

describe('mergedTradeoffs', () => {
  it('lists merges newest first with their last trade-off, skipping merges without one', () => {
    expect(mergedTradeoffs(events)).toEqual([
      {
        ...{ pull: 2, mergedAt: '2026-11-03T00:00:00Z', commit: 'm2', head: 'h2', net: -0.75 },
        ...{ class: 'worse', aspects: { maintainability: -0.75, security: 0 } },
      },
      {
        ...{ pull: 1, mergedAt: '2026-11-01T00:00:00Z', commit: 'm1', head: 'h1', net: 2 },
        ...{ class: 'improved', aspects: { maintainability: 2, security: 0 } },
      },
    ]);
  });

  it('keeps the last `limit` merges', () => {
    expect(mergedTradeoffs(events, 1).map((merge) => merge.pull)).toEqual([2]);
  });
});
