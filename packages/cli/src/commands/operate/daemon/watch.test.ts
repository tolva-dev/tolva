import type { ChangeTrigger } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '@tolva/runtime/forge/forge.fixtures.ts';
import { loopOf } from './loop.fixtures.ts';
import { runLoop } from './loop.ts';
import { createWatch } from './watch.ts';

const comment: ChangeTrigger = {
  kind: 'comment',
  number: 3,
  body: '/tolva wait',
  at: '2026-11-30T10:00:00Z',
};

describe('createWatch', () => {
  it('polls the tracked clones with their cursors and keeps recent comments', async () => {
    const changes = vi
      .fn()
      .mockResolvedValueOnce({ cursor: 'c1', triggers: [] })
      .mockResolvedValueOnce({ cursor: 'c2', triggers: [comment] });
    const forge = fakeForge({ changes });
    const watch = createWatch({
      forgeFor: async () => forge,
      log: () => undefined,
      now: () => new Date('2026-11-30T12:00:00Z'),
    });
    watch.track([{ slug: 'o/r', path: '/clones/o/r' }]);
    expect(await watch.poll()).toEqual(new Map());
    expect(await watch.poll()).toEqual(new Map([['o/r', [comment]]]));
    expect(changes.mock.calls).toEqual([[undefined], ['c1']]);
    expect(watch.comments('o/r')).toEqual([comment]);
  });

  it('logs a forge that fails and skips one without the capability', async () => {
    const logged: Record<string, unknown>[] = [];
    const failing = fakeForge({ changes: vi.fn().mockRejectedValue(new Error('rate limited')) });
    const watch = createWatch({
      forgeFor: async (path) => (path === '/a' ? failing : fakeForge()),
      log: (event) => logged.push(event),
    });
    watch.track([
      { slug: 'o/a', path: '/a' },
      { slug: 'o/b', path: '/b' },
    ]);
    expect(await watch.poll()).toEqual(new Map());
    expect(logged).toEqual([{ event: 'error', repo: 'o/a', message: 'rate limited' }]);
  });
});

describe('createWatch receive', () => {
  it('keeps delivered triggers of tracked repositories for the next poll, without asking', async () => {
    const changes = vi.fn();
    const wake = vi.fn();
    const watch = createWatch({
      forgeFor: async () => fakeForge({ changes }),
      log: vi.fn(),
      wake,
      now: () => new Date('2026-11-30T12:00:00Z'),
    });
    expect(watch.receive('o/r', [comment])).toBe(false);
    watch.track([{ slug: 'o/r', path: '/clones/o/r' }]);
    expect(watch.receive('o/r', [comment])).toBe(true);
    expect(wake).toHaveBeenCalledOnce();
    expect(watch.comments('o/r')).toEqual([comment]);
    expect(await watch.poll(false)).toEqual(new Map([['o/r', [comment]]]));
    expect(await watch.poll(false)).toEqual(new Map());
    expect(changes).not.toHaveBeenCalled();
  });
});

describe('runLoop', () => {
  it('sweeps once with --once', async () => {
    const loop = loopOf({ once: true });
    expect(await runLoop(loop.options)).toBe(1);
    expect(loop.sweeps).toBe(1);
  });

  it('runs triggered passes between sweeps and sweeps again when the interval is up', async () => {
    const loop = loopOf({ intervalMs: 300, pollMs: 100, triggersAt: [2], stopAfterSweeps: 2 });
    const passes = await runLoop(loop.options);
    expect(loop.triggered).toHaveLength(1);
    expect(loop.sweeps).toBe(2);
    expect(passes).toBe(3);
  });

  it('only waits for the sweep when polling is off', async () => {
    const loop = loopOf({ intervalMs: 300, pollMs: 0, stopAfterSweeps: 2 });
    await runLoop(loop.options);
    expect(loop.polls).toBe(0);
    expect(loop.waits).toEqual([300]);
  });

  it('runs a pass for delivered triggers when the wait ends early, without polling', async () => {
    const loop = loopOf({ intervalMs: 300, pollMs: 0, stopAfterSweeps: 2 });
    const received = new Map([['o/r', [comment]]]);
    const asks: boolean[] = [];
    let now = 0;
    const options = {
      ...loop.options,
      clock: () => now,
      wait: async (ms: number) => {
        now += asks.length === 1 ? 10 : ms;
        return true;
      },
      watch: {
        ...loop.options.watch,
        poll: async (ask = true) => {
          asks.push(ask);
          return asks.length === 2 ? received : new Map();
        },
      },
    };
    await runLoop(options);
    expect(asks).toEqual([false, false, false]);
    expect(loop.triggered).toEqual([received]);
  });
});
