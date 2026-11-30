import type { EventDraft, EventReader } from '@tolva/core';
import type { NotificationsConfig } from '../../../runtime/config/notifications.ts';
import type { Channel } from '../../../runtime/notify/channels.ts';

export { channelsOf } from '../../../runtime/notify/channels.ts';
import { createNotify } from '../../../runtime/notify/notify.ts';

export interface DaemonNotifySources {
  config: NotificationsConfig;
  channels: readonly Channel[];
  read: EventReader;
  record(draft: EventDraft): void;
  log(event: Record<string, unknown>): void;
  dryRun: boolean;
  fetch: typeof fetch;
}

/**
 * Wraps a pass so the daemon's notify step runs after it, with the schedule from the owner config;
 * a failure is logged as an error instead of stopping the loop.
 */
export function daemonNotify(sources: DaemonNotifySources): <T>(pass: Promise<T>) => Promise<T> {
  const { config = {}, ...rest } = sources;
  const schedule = { digest: config.digest, at: config.at, quiet: config.quiet };
  const notify = createNotify({
    ...rest,
    schedule: { ...schedule, timeZone: config.timeZone },
    now: () => new Date(),
  });
  const safely = () =>
    notify().catch((error: unknown) =>
      sources.log({ event: 'error', message: `notify: ${String(error)}` }),
    );
  return async (pass) => {
    const result = await pass;
    await safely();
    return result;
  };
}
