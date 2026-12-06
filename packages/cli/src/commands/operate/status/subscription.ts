import {
  rateLimitQuery,
  rateLimitWindows,
  subscriptionRows,
  type EventReader,
  type SubscriptionCeilings,
  type SubscriptionRow,
} from '@tolva/core';

/** The plan windows the agents last reported, each against the ceiling the owner set for it. */
export function subscriptionStatus(
  read: EventReader,
  now: Date,
  ceilings?: SubscriptionCeilings,
): SubscriptionRow[] {
  return subscriptionRows(rateLimitWindows(read(rateLimitQuery(now)), now), ceilings);
}
