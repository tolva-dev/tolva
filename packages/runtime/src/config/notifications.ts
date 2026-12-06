import { z } from 'zod';

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'is not HH:MM');

const timeZone = z.string().refine(knownTimeZone, 'is not an IANA time zone');

const channel = z
  .looseObject({
    notifier: z.string().min(1),
    name: z.string().min(1).optional(),
  })
  .describe(
    "One channel: the notifier id and that notifier's own settings (a URL, a secret), which only the notifier reads. `name` tells two channels of one notifier apart; it defaults to the notifier id.",
  );

/** `notifications` in the owner config only: a repository cannot redirect the owner's messages. */
export const notificationsConfig = z
  .strictObject({
    channels: z.array(channel),
    digest: z.enum(['daily']),
    at: clock,
    quiet: z.strictObject({ from: clock, to: clock }),
    timeZone,
  })
  .partial()
  .optional();

export type NotificationsConfig = z.infer<typeof notificationsConfig>;

function knownTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
