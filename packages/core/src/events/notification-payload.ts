import { notificationReasons } from '@tolva/plugin';
import { z } from 'zod';

/** One send of one item to one channel; `key` and `channel` dedupe, so each item goes out once. */
export const notificationPayload = z.object({
  key: z.string(),
  reason: z.enum(notificationReasons),
  /** The channel's name in the owner config, and the notifier it uses. */
  channel: z.string(),
  notifier: z.string(),
  outcome: z.enum(['sent', 'failed']),
  /** Sent as part of a daily digest. */
  digest: z.boolean().optional(),
  /** Why the send failed, with the channel's configured values masked. */
  error: z.string().optional(),
});
