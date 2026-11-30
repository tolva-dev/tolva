import type { ChangeTrigger } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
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
});
