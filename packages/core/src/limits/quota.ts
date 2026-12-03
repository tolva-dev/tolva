import type { ForgeQuota } from '@tolva/plugin';
import type { TierName } from '../flow/tiers.ts';

/** The `work/limited` reason of an item held back for the forge's rate limit. */
export const quotaReason = 'quota';

/** The share of a credential's rate limit kept for the tiers below: `scheduler.quota.reserve`. */
export const defaultQuotaReserve = 0.1;

/** The tiers that may spend the reserve: what is closest to done and what people wait on. */
export const reserveTiers: readonly TierName[] = ['merge-ready', 'unblocking', 'people-waiting'];

/**
 * Pure: whether the forge quota holds an item of the tier back until it resets. An exhausted quota
 * pauses every item; one inside the reserve defers every tier but the reserve tiers. A quota whose
 * window has reset, or none, holds nothing back.
 */
export function quotaLimit(
  quota: ForgeQuota | undefined,
  tier: TierName,
  reserve: number,
  now: Date,
): string | undefined {
  if (!quota || !inWindow(quota, now)) return undefined;
  if (quotaPaused(quota, now)) return quotaReason;
  if (quota.remaining > quota.limit * reserve) return undefined;
  return reserveTiers.includes(tier) ? undefined : quotaReason;
}

/** Whether nothing that calls the forge can run before the quota's window resets. */
export function quotaPaused(quota: ForgeQuota | undefined, now: Date): boolean {
  return quota !== undefined && inWindow(quota, now) && quota.remaining <= 0;
}

function inWindow(quota: ForgeQuota, now: Date): boolean {
  return Date.parse(quota.resetAt) > now.getTime();
}
