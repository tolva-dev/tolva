import type { EventDraft } from '@tolva/core';
import type { OwnerConfig } from '../../../runtime/config/config.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';
import { pinnedTools } from '../../../runtime/storage/pinned.ts';
import { prunedEvent, pruneStorage } from '../../../runtime/storage/prune.ts';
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

/**
 * The daemon's storage step before each sweep: run directories of gone processes every time, and
 * every store's budget on the first sweep and then hourly. What it removed is logged and recorded.
 */
export function storageSweep(deps: StorageSweepDependencies): () => Promise<void> {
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
