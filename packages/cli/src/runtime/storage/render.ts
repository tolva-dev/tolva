import {
  bytesText,
  overLimit,
  type LastPrune,
  type StorageReport,
  type StoreUsage,
} from './usage.ts';

/** One line per store, then what the last prune removed. */
export function storageLines({ stores, lastPrune }: StorageReport): string[] {
  return [...stores.map(usageText), lastPruneText(lastPrune)];
}

export function usageText(usage: StoreUsage): string {
  const limit = usage.maxBytes === null ? '' : ` of ${bytesText(usage.maxBytes)}`;
  const over = overLimit(usage) ? ' (over the limit)' : '';
  return `${usage.store} ${bytesText(usage.bytes)}${limit}${over}`;
}

export function lastPruneText(last: LastPrune | null): string {
  if (!last) return 'last prune: none recorded';
  const removed = last.stores
    .filter((each) => each.removed > 0)
    .map((each) => `${each.store} ${each.removed} (${bytesText(each.bytes)})`);
  return `last prune ${last.at} by ${last.by}: ${removed.join(', ') || 'nothing'}`;
}
