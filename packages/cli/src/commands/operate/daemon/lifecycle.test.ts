import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EventDraft, RunEvent } from '@tolva/core';
import type { DaemonStatus } from '@tolva/runtime/daemon/status-file.ts';
import { daemonLifecycle, type LifecycleSources } from './lifecycle.ts';
import type { Update } from './update/update.ts';

function sources(more: Partial<LifecycleSources> = {}) {
  const recorded: EventDraft[] = [];
  const logged: Record<string, unknown>[] = [];
  const fatal = new EventEmitter();
  const exit = vi.fn();
  const notify = vi.fn(async () => undefined);
  const drain = vi.fn();
  const base: LifecycleSources = {
    ...{ pid: 9, once: false, previous: undefined, read: () => [] as RunEvent[] },
    ...{ record: (draft) => recorded.push(draft), log: (event) => logged.push(event) },
    ...{ alive: () => false, drain, signal: () => undefined, notify, fatal, exit },
    status: () => ({ startedAt: '2026-12-22T00:00:00.000Z', passes: 3 }),
    now: () => 0,
  };
  return { all: { ...base, ...more }, recorded, logged, fatal, exit, notify, drain };
}

const update = (apply = async () => undefined): Update => ({ from: 'a1', to: 'b2', apply });

describe('daemonLifecycle', () => {
  afterEach(() => vi.useRealTimers());

  it('records the daemon before it that died unseen', async () => {
    const previous = { pid: 7, state: 'running', startedAt: 's', heartbeatAt: 'h' } as DaemonStatus;
    const made = sources({ previous });
    await daemonLifecycle(made.all);
    expect(made.recorded[0]?.payload).toMatchObject({ reason: 'crashed', pid: 7 });
    expect(made.logged[0]).toMatchObject({ event: 'exit', reason: 'crashed' });
  });

  it('records a fatal error, notifies, and exits 1', async () => {
    const made = sources();
    await daemonLifecycle(made.all);
    made.fatal.emit('uncaughtException', new TypeError('boom'));
    expect(made.recorded[0]?.payload).toEqual({
      ...{ reason: 'error', pid: 9, startedAt: '2026-12-22T00:00:00.000Z', passes: 3 },
      message: 'TypeError: boom',
    });
    await vi.waitFor(() => expect(made.exit).toHaveBeenCalledWith(1));
    expect(made.notify).toHaveBeenCalledOnce();
  });

  it('exits 1 without the notify when it hangs', async () => {
    vi.useFakeTimers();
    const made = sources({ notify: () => new Promise(() => undefined) });
    await daemonLifecycle(made.all);
    made.fatal.emit('unhandledRejection', 'lost');
    await vi.advanceTimersByTimeAsync(5_000);
    expect(made.exit).toHaveBeenCalledWith(1);
  });

  it('drains for an update, applies it once the loop ended, and records the exit', async () => {
    const apply = vi.fn(async () => undefined);
    const made = sources({ findUpdate: async () => async () => update(apply) });
    const lifecycle = await daemonLifecycle(made.all);
    await lifecycle.check();
    expect(made.drain).toHaveBeenCalledWith('b2');
    expect(apply).not.toHaveBeenCalled();
    const exit = await lifecycle.finish();
    expect(apply).toHaveBeenCalledOnce();
    expect(exit).toMatchObject({
      reason: 'update',
      update: { from: 'a1', to: 'b2', outcome: 'applied' },
    });
    expect(made.recorded.at(-1)?.payload).toEqual(exit);
    expect(made.fatal.listenerCount('uncaughtException')).toBe(0);
  });

  it('records a failed update with its error', async () => {
    const failing = async () => {
      throw new Error('pnpm install failed');
    };
    const made = sources({ findUpdate: async () => async () => update(failing) });
    const lifecycle = await daemonLifecycle(made.all);
    await lifecycle.check();
    expect(await lifecycle.finish()).toMatchObject({
      update: { outcome: 'failed' },
      message: 'Error: pnpm install failed',
    });
  });

  it('logs why it cannot update, and never looks with --once', async () => {
    const made = sources({ findUpdate: async () => 'not a checkout' });
    await (await daemonLifecycle(made.all)).check();
    expect(made.logged).toEqual([{ event: 'update', skipped: 'not a checkout' }]);
    const find = vi.fn(async () => 'x');
    await daemonLifecycle(sources({ once: true, findUpdate: find }).all);
    expect(find).not.toHaveBeenCalled();
  });

  it('names the signal it drained on', async () => {
    const made = sources({ signal: () => 'SIGTERM' });
    expect(await (await daemonLifecycle(made.all)).finish()).toMatchObject({
      reason: 'signal',
      signal: 'SIGTERM',
    });
  });
});
