import {
  ceilingReason,
  overCeiling,
  rateLimitQuery,
  rateLimitWindows,
  subscriptionRows,
  type SubscriptionRow,
  type WorkItem,
} from '@tolva/core';
import type { AdmissionSources } from './admission.ts';
import { usesAgent } from './limits.ts';

/**
 * Why the subscription ceilings hold an item that calls a model back: a plan window the agents
 * last reported at or over its ceiling, until the window resets.
 */
export function subscriptionLimit(item: WorkItem, sources: AdmissionSources): string | undefined {
  const over = overWindow(item, sources);
  return over && ceilingReason(over);
}

/** When the subscription hold with this reason lifts: the reset of the window behind it. */
export function subscriptionUntil(
  item: WorkItem,
  reason: string,
  sources: AdmissionSources,
): string | undefined {
  const over = overWindow(item, sources);
  return over && ceilingReason(over) === reason ? over.resetsAt : undefined;
}

function overWindow(item: WorkItem, sources: AdmissionSources): SubscriptionRow | undefined {
  if (!usesAgent(item.kind) || !sources.subscription) return undefined;
  const now = sources.now();
  const windows = rateLimitWindows(sources.read(rateLimitQuery(now)), now);
  return overCeiling(subscriptionRows(windows, sources.subscription));
}
