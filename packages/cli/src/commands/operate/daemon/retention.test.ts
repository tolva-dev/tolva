import { describe, expect, it, vi } from 'vitest';
import { retention } from './retention.ts';

const shrank = { envelopes: 2, snapshots: 0, legacyDropped: false };

describe('retention', () => {
  it('prunes on the first call, then once a day, before the retention window', () => {
    const prune = vi.fn(() => shrank);
    let now = Date.parse('2026-11-30T00:00:00Z');
    const due = retention({ prune }, 10, () => new Date(now));
    expect(due()).toEqual({ event: 'pruned', ...shrank });
    expect(prune).toHaveBeenCalledWith('2026-11-20T00:00:00.000Z');
    now += 3_600_000;
    expect(due()).toBeUndefined();
    now += 86_400_000;
    due();
    expect(prune).toHaveBeenCalledTimes(2);
  });

  it('stays quiet when nothing shrank and reports a failure as an error', () => {
    const none = { envelopes: 0, snapshots: 0, legacyDropped: false };
    expect(retention({ prune: () => none })()).toBeUndefined();
    const failing = retention({
      prune: () => {
        throw new Error('locked');
      },
    });
    expect(failing()).toEqual({
      event: 'error',
      message: 'run log: pruning failed: Error: locked',
    });
  });
});
