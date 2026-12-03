import { quotaPaused } from '@tolva/core';
import type { ForgeQuota } from '@tolva/forge';

/** A repository's forge quota as the daemon reads it: live, since commands keep spending it. */
export type QuotaReader = () => ForgeQuota | undefined;

/** When the forge quota of the credential resets, while it is exhausted; else undefined. */
export function pausedUntil(quota: QuotaReader | undefined, now: Date): string | undefined {
  const current = quota?.();
  return quotaPaused(current, now) ? current?.resetAt : undefined;
}

/** One quota per credential, newest reading first wins, sorted by credential. */
export function quotasOf(readers: readonly (QuotaReader | undefined)[]): ForgeQuota[] {
  const read = readers.flatMap((reader) => reader?.() ?? []);
  const newest = new Map<string, ForgeQuota>();
  read
    .toSorted((a, b) => a.observedAt.localeCompare(b.observedAt))
    .forEach((quota) => newest.set(quota.key, quota));
  return [...newest.values()].toSorted((a, b) => a.key.localeCompare(b.key));
}
