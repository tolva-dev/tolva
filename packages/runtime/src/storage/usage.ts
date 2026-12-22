import type { EventReader, StoragePruned } from '@tolva/core';
import type { OwnerConfig } from '../config/config.ts';
import { budgetedStores, storageLimits, type BudgetedStore } from './budgets.ts';
import { sizeOf } from './entries.ts';
import type { Budget } from './evict.ts';
import { storeNames, storePaths, type StoreName } from './stores.ts';

/** One store's disk use, with its size limit when it has one. */
export interface StoreUsage {
  store: StoreName;
  path: string;
  bytes: number;
  maxBytes: number | null;
}

/** The last prune that removed anything: when, and what it removed from each store. */
export interface LastPrune {
  at: string;
  by: StoragePruned['by'];
  stores: StoragePruned['stores'];
}

export interface StorageReport {
  stores: StoreUsage[];
  lastPrune: LastPrune | null;
}

export interface UsageSources {
  env: Record<string, string | undefined>;
  home: string;
  owner: OwnerConfig | undefined;
  /** The run log, for the last `storage/pruned`; none without it. */
  read?: EventReader | undefined;
}

/** How much each store holds now and what the last prune removed. */
export async function storageReport(sources: UsageSources): Promise<StorageReport> {
  const paths = storePaths(sources.env, sources.home);
  const { budgets } = storageLimits(sources.owner);
  const sizes = await Promise.all(storeNames.map((store) => sizeOf(paths[store])));
  const stores = storeNames.map((store, index) => ({
    store,
    path: paths[store],
    bytes: sizes[index] ?? 0,
    maxBytes: limitOf(store, budgets),
  }));
  return { stores, lastPrune: lastPrune(sources.read) };
}

/** Whether a store holds more than its size limit, which the next prune fixes. */
export function overLimit(usage: StoreUsage): boolean {
  return usage.maxBytes !== null && usage.bytes > usage.maxBytes;
}

/** A byte count as people read it: `512 B`, `3.4 MB`. */
export function bytesText(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const power = Math.min(
    units.length - 1,
    Math.floor(Math.log(Math.max(bytes, 1)) / Math.log(1024)),
  );
  const value = bytes / 1024 ** power;
  return `${power === 0 ? Math.round(value) : value.toFixed(1)} ${units[power]}`;
}

function limitOf(store: StoreName, budgets: Record<BudgetedStore, Budget>): number | null {
  const budgeted = (budgetedStores as readonly string[]).includes(store);
  return budgeted ? (budgets[store as BudgetedStore].maxBytes ?? null) : null;
}

function lastPrune(read: EventReader | undefined): LastPrune | null {
  const [event] = read?.({ kind: 'storage/pruned', limit: 1 }) ?? [];
  if (event?.kind !== 'storage/pruned') return null;
  return { at: event.at, ...event.payload };
}
