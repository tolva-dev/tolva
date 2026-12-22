import { join, relative, sep } from 'node:path';
import type { PrunedStore } from '@tolva/core';
import type { StorageLimits } from './budgets.ts';
import { directoryEntries, directoryPaths, entryOf, fileEntries, type Entry } from './entries.ts';
import { evictions, type Budget } from './evict.ts';
import { unpinnedEntries, type PinnedTools } from './pinned.ts';
import { cloneOwnerFile, type StoreName } from './stores.ts';
import { sweepTempBase } from './temp-sweep.ts';
import { processAlive } from '../daemon/process.ts';
import { ownedByOther, startTimeOf } from '../locks/owner.ts';

/** What planning a prune reads: where the stores are, their limits, and the configured repositories. */
export interface PlanContext {
  paths: Record<StoreName, string>;
  limits: StorageLimits;
  repositories: readonly string[];
  now: number;
  alive?: ((pid: number) => boolean) | undefined;
  /** The tool versions tolva runs; cached outputs of other versions of those tools go. */
  pinned?: PinnedTools | undefined;
}

/** The entries a prune removes from one store; nothing is removed here. */
export function planStore(store: PrunedStore, context: PlanContext): Promise<Entry[]> {
  return planners[store](context);
}

const planners: Record<PrunedStore, (context: PlanContext) => Promise<Entry[]>> = {
  tools: toolEntries,
  releases: ({ paths, limits, now }) =>
    budgeted(fileEntries(paths.releases), limits.budgets.releases, now),
  recordings: ({ paths, limits, now }) =>
    budgeted(directoryEntries(paths.recordings, 4), limits.budgets.recordings, now),
  clones: ({ paths, limits, repositories, alive }) =>
    limits.keepUnlistedClones
      ? Promise.resolve([])
      : unlistedClones(paths.clones, repositories, alive ?? processAlive),
  temp: staleTemp,
};

/** Outputs of tool versions no longer pinned, then whatever the tool cache budget evicts. */
async function toolEntries({ paths, limits, now, pinned }: PlanContext): Promise<Entry[]> {
  const entries = await fileEntries(paths.tools);
  const unpinned = pinned ? unpinnedEntries(entries, paths.tools, pinned) : [];
  const gone = new Set(unpinned);
  const kept = entries.filter((entry) => !gone.has(entry));
  return [...unpinned, ...evictions(kept, limits.budgets.tools, now)];
}

async function budgeted(listing: Promise<Entry[]>, budget: Budget, now: number): Promise<Entry[]> {
  return evictions(await listing, budget, now);
}

/**
 * Clones of repositories no longer configured; none while no repository is configured at all, and
 * never one another live daemon uses (it may still list the repository).
 */
async function unlistedClones(
  root: string,
  repositories: readonly string[],
  alive: (pid: number) => boolean,
): Promise<Entry[]> {
  if (repositories.length === 0) return [];
  const listed = new Set(repositories.map((slug) => slug.toLowerCase()));
  const slugOf = (path: string) => relative(root, path).split(sep).join('/').toLowerCase();
  const unlisted = (await directoryPaths(root, 2)).filter(
    (path) => !isListed(slugOf(path), listed),
  );
  const liveness = { alive, startOf: startTimeOf };
  const owned = await Promise.all(
    unlisted.map((path) => ownedByOther(join(path, '.git'), cloneOwnerFile, liveness)),
  );
  return Promise.all(unlisted.filter((_, index) => !owned[index]).map(entryOf));
}

async function staleTemp({ paths, limits, now, alive }: PlanContext): Promise<Entry[]> {
  const options = { base: paths.temp, now, maxAgeMs: limits.tempMaxAgeMs, dryRun: true };
  const stale = await sweepTempBase(alive ? { ...options, alive } : options);
  return Promise.all(stale.map(entryOf));
}

/** A clone directory still configured: the slug itself, or the groups above a nested one. */
function isListed(slug: string, listed: ReadonlySet<string>): boolean {
  return listed.has(slug) || [...listed].some((each) => each.startsWith(`${slug}/`));
}
