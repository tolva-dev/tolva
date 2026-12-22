import type { EventDraft } from '@tolva/core';
import type { OwnerConfig } from '@tolva/runtime/config/config.ts';
import { builtinModules } from '@tolva/runtime/builtins/index.ts';
import { pinnedTools } from '@tolva/runtime/storage/pinned.ts';
import { prunedEvent, pruneStorage } from '@tolva/runtime/storage/prune.ts';
import { messageOf } from './sweep.ts';

export interface StorageSweepDependencies {
  env: Record<string, string | undefined>;
  home: string;
  owner: OwnerConfig | undefined;
  record(draft: EventDraft): void;
  log(event: Record<string, unknown>): void;
  now?: () => number;
  prune?: typeof pruneStorage;
}

/** How often a sweep enforces every store's budget; stale temp directories go on every sweep. */
export const storagePruneIntervalMs = 3_600_000;

/** How often the storage step also runs on its own, so a pass that takes hours holds no prune back. */
export const storageTimerMs = storagePruneIntervalMs / 4;

/** The timers the storage step runs on; tests pass fakes. */
export interface StorageTimers {
  setInterval(run: () => void, ms: number): { unref?(): unknown };
  clearInterval(handle: unknown): void;
}

/**
 * The daemon's storage step before each sweep: run directories of gone processes every time, and
 * every store's budget on the first sweep and then hourly. What it removed is logged and recorded.
 * One step runs at a time; a call while one runs waits for it.
 */
export function storageSweep(deps: StorageSweepDependencies): () => Promise<void> {
  const step = storageStep(deps);
  let running: Promise<void> | undefined;
  return () => (running ??= step().finally(() => (running = undefined)));
}

/** Runs the storage step every `storageTimerMs` besides the sweeps; returns how to stop it. */
export function storageTimer(step: () => Promise<void>, timers: StorageTimers = globalThis) {
  const handle = timers.setInterval(() => void step(), storageTimerMs);
  handle.unref?.();
  return () => timers.clearInterval(handle);
}

function storageStep(deps: StorageSweepDependencies): () => Promise<void> {
  const now = deps.now ?? Date.now;
  const prune = deps.prune ?? pruneStorage;
  let last: number | undefined;
  return async () => {
    const at = now();
    const due = last === undefined || at - last >= storagePruneIntervalMs;
    if (due) last = at;
    const sources = { env: deps.env, home: deps.home, owner: deps.owner, now: at, dryRun: false };
    const pinned = { pinned: pinnedTools(builtinModules) };
    try {
      const pruned = await prune(due ? { ...sources, ...pinned } : { ...sources, only: ['temp'] });
      const event = prunedEvent(pruned, 'daemon');
      if (!event) return;
      deps.record(event);
      deps.log({ event: 'storage', ...event.payload });
    } catch (error) {
      deps.log({ event: 'error', message: `storage: pruning failed: ${messageOf(error)}` });
    }
  };
}
