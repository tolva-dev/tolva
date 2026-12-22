import type { RateLimitWindow } from '../usage/rate-limits.ts';

/** `agents.limits.subscription`: the utilization, in percent, above which no agent work starts, per window name. */
export type SubscriptionCeilings = Readonly<Record<string, number | undefined>>;

/** A window against its ceiling: null without one. */
export interface SubscriptionRow extends RateLimitWindow {
  ceiling: number | null;
}

/** Pure: every window with the ceiling the owner set for its name. */
export function subscriptionRows(
  windows: readonly RateLimitWindow[],
  ceilings: SubscriptionCeilings = {},
): SubscriptionRow[] {
  return windows.map((window) => ({ ...window, ceiling: ceilings[window.name] ?? null }));
}

/** The first current window at or above its ceiling: agent work waits for its reset. */
export function overCeiling(rows: readonly SubscriptionRow[]): SubscriptionRow | undefined {
  return rows.find((row) => row.current && row.ceiling !== null && row.usedPercent >= row.ceiling);
}

/** Why a window at its ceiling holds agent work; when it lifts is the window's reset. */
export function ceilingReason(row: SubscriptionRow): string {
  const plan = row.plan === undefined ? row.agent : `${row.agent} ${row.plan}`;
  return `${plan} ${row.name} window at ${row.usedPercent}%, at or over its ${row.ceiling}% ceiling`;
}
