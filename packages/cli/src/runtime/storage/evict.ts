import type { Entry } from './entries.ts';

/** A store's budget: the most it may hold and how long an entry may go unwritten. */
export interface Budget {
  maxBytes?: number | undefined;
  maxAgeMs?: number | undefined;
}

/**
 * Pure: the entries to remove so a store keeps to its budget: those older than its age limit,
 * then the least recently written until what is left fits its size limit.
 */
export function evictions(entries: readonly Entry[], budget: Budget, now: number): Entry[] {
  const expired = entries.filter((entry) => expiredAt(entry, budget, now));
  const kept = entries.filter((entry) => !expired.includes(entry));
  return [...expired, ...overBudget(kept, budget.maxBytes)];
}

function expiredAt(entry: Entry, { maxAgeMs }: Budget, now: number): boolean {
  return maxAgeMs !== undefined && now - entry.mtimeMs > maxAgeMs;
}

function overBudget(entries: readonly Entry[], maxBytes: number | undefined): Entry[] {
  if (maxBytes === undefined) return [];
  const newestFirst = entries.toSorted((a, b) => b.mtimeMs - a.mtimeMs);
  const totals = newestFirst.reduce<number[]>(
    (sums, entry) => [...sums, (sums.at(-1) ?? 0) + entry.bytes],
    [],
  );
  return newestFirst.filter((_, index) => (totals[index] ?? 0) > maxBytes);
}
