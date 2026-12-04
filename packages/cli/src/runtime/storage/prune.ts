import { rm } from 'node:fs/promises';
import { machineRepo, prunedStores, type EventDraft, type PrunedStore } from '@tolva/core';
import type { OwnerConfig } from '../config/config.ts';
import { storageLimits } from './budgets.ts';
import type { Entry } from './entries.ts';
import type { PinnedTools } from './pinned.ts';
import { planStore } from './plans.ts';
import { storePaths } from './stores.ts';
import { repositorySlug } from '../forge/repositories.ts';

export interface PruneSources {
  env: Record<string, string | undefined>;
  home: string;
  owner: OwnerConfig | undefined;
  now: number;
  /** Reports what would go and removes nothing. */
  dryRun: boolean;
  alive?: (pid: number) => boolean;
  /** The tool versions tolva runs (`pinnedTools`); other versions' cached outputs go. */
  pinned?: PinnedTools;
  /** Prunes only these stores; every store without it. */
  only?: readonly PrunedStore[];
}

/** What one store lost: the paths removed (or that would be) and their bytes. */
export interface StorePruned {
  store: PrunedStore;
  removed: string[];
  bytes: number;
}

/**
 * Keeps every store to its budget: outputs of tool versions no longer pinned, expired and least
 * recently written cache entries and recordings, clones of repositories no longer configured, and
 * run directories of gone processes.
 */
export async function pruneStorage(sources: PruneSources): Promise<StorePruned[]> {
  const context = {
    paths: storePaths(sources.env, sources.home),
    limits: storageLimits(sources.owner),
    repositories: (sources.owner?.repositories ?? []).map(repositorySlug),
    ...{ now: sources.now, alive: sources.alive, pinned: sources.pinned },
  };
  const stores = sources.only ?? prunedStores;
  const planned = await Promise.all(stores.map((store) => planStore(store, context)));
  const paths = planned.flat().map((entry) => entry.path);
  if (!sources.dryRun)
    await Promise.all(paths.map((path) => rm(path, { recursive: true, force: true })));
  return stores.map((store, index) => prunedOf(store, planned[index] ?? []));
}

/** The `storage/pruned` event for a prune that removed something; none otherwise. */
export function prunedEvent(
  pruned: StorePruned[],
  by: 'daemon' | 'command',
): PrunedEvent | undefined {
  if (pruned.every((each) => each.removed.length === 0)) return undefined;
  const stores = pruned.map(({ store, removed, bytes }) => ({
    store,
    removed: removed.length,
    bytes,
  }));
  const payload = { by, stores };
  return {
    repo: machineRepo,
    subject: { kind: 'repository' },
    version: null,
    kind: 'storage/pruned',
    payload,
  };
}

/** The `storage/pruned` event draft. */
export type PrunedEvent = Extract<EventDraft, { kind: 'storage/pruned' }>;

function prunedOf(store: PrunedStore, entries: Entry[]): StorePruned {
  const bytes = entries.reduce((sum, entry) => sum + entry.bytes, 0);
  return { store, removed: entries.map((entry) => entry.path), bytes };
}
