import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { EventDraft } from '@tolva/core';
import { file, machine, now } from '@tolva/runtime/storage/storage.fixtures.ts';
import { storagePruneIntervalMs, storageSweep, storageTimer, storageTimerMs } from './storage.ts';

describe('storageSweep', () => {
  it('enforces every budget hourly and sweeps stale run directories every time', async () => {
    const made = await machine();
    const tools = join(made.env.XDG_CACHE_HOME, 'tolva', 'tools');
    const recorded: EventDraft[] = [];
    const logged: Record<string, unknown>[] = [];
    let clock = now;
    const sweep = storageSweep({
      ...{ env: made.env, home: made.home, owner: undefined },
      ...{ record: (draft) => recorded.push(draft), log: (event) => logged.push(event) },
      now: () => clock,
    });
    await file(join(tools, 'a.json'), 10, 60);
    await sweep();
    expect(recorded.map((draft) => draft.kind)).toEqual(['storage/pruned']);
    expect(logged[0]).toMatchObject({ event: 'storage', by: 'daemon' });
    await file(join(tools, 'b.json'), 10, 60);
    await mkdir(join(made.env.TOLVA_TMP, 'run-4000000'), { recursive: true });
    clock += storagePruneIntervalMs / 2;
    await sweep();
    expect(recorded).toHaveLength(2);
    expect(recorded[1]?.payload).toEqual({
      by: 'daemon',
      stores: [{ store: 'temp', removed: 1, bytes: 0 }],
    });
    clock += storagePruneIntervalMs;
    await sweep();
    expect(recorded).toHaveLength(3);
  });

  it('logs a failure instead of stopping the sweep', async () => {
    const logged: Record<string, unknown>[] = [];
    const sweep = storageSweep({
      ...{ env: {}, home: '/nowhere', owner: undefined },
      ...{ record: () => undefined, log: (event) => logged.push(event) },
      prune: async () => {
        throw new Error('disk gone');
      },
    });
    await sweep();
    expect(logged).toEqual([{ event: 'error', message: 'storage: pruning failed: disk gone' }]);
  });

  it('runs one step at a time, a call meanwhile waiting for the running one', async () => {
    let calls = 0;
    let finish: () => void = () => undefined;
    const sweep = storageSweep({
      ...{ env: {}, home: '/nowhere', owner: undefined },
      ...{ record: () => undefined, log: () => undefined },
      prune: () => {
        calls += 1;
        return new Promise((resolve) => (finish = () => resolve([])));
      },
    });
    const first = sweep();
    const second = sweep();
    finish();
    await Promise.all([first, second]);
    expect(calls).toBe(1);
  });
});

describe('storageTimer', () => {
  it('runs the step on its own interval, unreferenced, until stopped', () => {
    const runs: (() => void)[] = [];
    const handle = { unref: vi.fn() };
    const cleared: unknown[] = [];
    const timers = {
      setInterval: (run: () => void, ms: number) => {
        expect(ms).toBe(storageTimerMs);
        runs.push(run);
        return handle;
      },
      clearInterval: (each: unknown) => cleared.push(each),
    };
    const step = vi.fn(async () => undefined);
    const stop = storageTimer(step, timers);
    runs.forEach((run) => run());
    expect(step).toHaveBeenCalledTimes(1);
    expect(handle.unref).toHaveBeenCalled();
    stop();
    expect(cleared).toEqual([handle]);
  });
});
