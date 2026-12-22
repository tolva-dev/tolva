import type { OwnerConfig } from '../config/config.ts';
import { defaultRetentionDays } from '../history/run-log-retention.ts';
import { defaultTempMaxAgeHours } from './temp-sweep.ts';
import type { Budget } from './evict.ts';

/** The stores with a size and age budget. */
export const budgetedStores = ['tools', 'releases', 'recordings'] as const;

export type BudgetedStore = (typeof budgetedStores)[number];

/** Each store's limits from the owner's `storage` config, defaults filled in. */
export interface StorageLimits {
  budgets: Record<BudgetedStore, Budget>;
  tempMaxAgeMs: number;
  keepUnlistedClones: boolean;
}

interface Limits {
  maxSizeMb?: number | undefined;
  maxAgeDays?: number | undefined;
}

const mb = 1024 * 1024;
const day = 86_400_000;

const defaults: Record<BudgetedStore, Limits> = {
  tools: { maxSizeMb: 1024, maxAgeDays: 30 },
  releases: { maxSizeMb: 64, maxAgeDays: 30 },
  recordings: { maxSizeMb: 4096 },
};

export function storageLimits(owner: OwnerConfig | undefined): StorageLimits {
  const storage = owner?.storage;
  const recordingsDays = owner?.runLog?.retentionDays ?? defaultRetentionDays;
  const fallback = {
    ...defaults,
    recordings: { ...defaults.recordings, maxAgeDays: recordingsDays },
  };
  const budgets = Object.fromEntries(
    budgetedStores.map((store) => [store, budgetOf({ ...fallback[store], ...storage?.[store] })]),
  ) as Record<BudgetedStore, Budget>;
  const hours = storage?.temp?.maxAgeHours ?? defaultTempMaxAgeHours;
  const keepUnlistedClones = storage?.clones?.keepUnlisted ?? false;
  return { budgets, tempMaxAgeMs: hours * 3_600_000, keepUnlistedClones };
}

function budgetOf({ maxSizeMb, maxAgeDays }: Limits): Budget {
  return {
    maxBytes: maxSizeMb === undefined ? undefined : Math.floor(maxSizeMb * mb),
    maxAgeMs: maxAgeDays === undefined ? undefined : maxAgeDays * day,
  };
}
