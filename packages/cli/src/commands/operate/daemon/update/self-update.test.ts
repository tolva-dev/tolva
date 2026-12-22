import { describe, expect, it, vi } from 'vitest';
import type { RunEvent } from '@tolva/core';
import { selfUpdate, selfUpdateCheckMs } from './self-update.ts';
import type { Update } from './update.ts';

const update: Update = { from: 'a', to: 'b', apply: async () => undefined };

function made(find: () => Promise<Update | string | undefined>, events: RunEvent[] = []) {
  let clock = 0;
  const logged: Record<string, unknown>[] = [];
  const drain = vi.fn();
  const updater = selfUpdate({
    find: vi.fn(find),
    read: () => events,
    now: () => clock,
    log: (event) => logged.push(event),
    drain,
  });
  return { updater, logged, drain, tick: (ms: number) => (clock += ms) };
}

describe('selfUpdate', () => {
  it('looks at most every interval, and drains once for what it found', async () => {
    let next: Update | undefined = undefined;
    const find = vi.fn(async () => next);
    const { updater, drain, tick } = made(find);
    await updater.check();
    next = update;
    tick(selfUpdateCheckMs - 1);
    await updater.check();
    expect(drain).not.toHaveBeenCalled();
    tick(1);
    await updater.check();
    expect(drain).toHaveBeenCalledExactlyOnceWith('b');
    expect(updater.pending()).toBe(update);
    tick(selfUpdateCheckMs);
    await updater.check();
    expect(find).toHaveBeenCalledTimes(2);
  });

  it('does not try again an update that failed before', async () => {
    const failed = {
      kind: 'daemon/exit',
      payload: { reason: 'update', pid: 1, update: { from: 'a', to: 'b', outcome: 'failed' } },
    } as RunEvent;
    const { updater, drain } = made(async () => update, [failed]);
    await updater.check();
    expect(drain).not.toHaveBeenCalled();
  });

  it('logs why it skips once per reason, and an error instead of throwing', async () => {
    let answer: () => Promise<string> = async () => 'dirty';
    const { updater, logged, tick } = made(() => answer());
    await updater.check();
    tick(selfUpdateCheckMs);
    await updater.check();
    answer = async () => {
      throw new Error('offline');
    };
    tick(selfUpdateCheckMs);
    await updater.check();
    expect(logged).toEqual([
      { event: 'update', skipped: 'dirty' },
      { event: 'error', message: 'self-update: Error: offline' },
    ]);
  });
});
