import type { EventDraft } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import type { DaemonStatus } from '../../../runtime/daemon/status-file.ts';
import { deadlineOf, type Deadlines } from './deadlines.ts';
import { startHeartbeat } from './heartbeat.ts';
import { quotasOf, type QuotaReader } from './quota.ts';
import { statusTracker, type StatusSettings } from './status.ts';
import { reservations } from './running.ts';
import { reportStuck } from './stuck.ts';

const heartbeatMs = 30_000;

export interface ObserveOptions {
  settings: StatusSettings;
  deadlines: Deadlines | undefined;
  stopping(): boolean;
  write(status: DaemonStatus): Promise<void>;
  record(draft: EventDraft): void;
  log(event: Record<string, unknown>): void;
}

/**
 * What the daemon knows about itself: the status tracker and its heartbeat file, the deadlines and
 * stuck reports of running items, and the forge quotas of every forge it opened.
 */
export function observeDaemon(options: ObserveOptions) {
  const readers = new Map<string, QuotaReader>();
  const tracker = statusTracker(options.settings, {
    now: () => new Date(),
    quotas: () => quotasOf([...readers.values()]),
    stopping: options.stopping,
  });
  const heartbeat = startHeartbeat(tracker, options.write, {
    everyMs: heartbeatMs,
    failed: (message) => options.log({ event: 'error', message: `status: ${message}` }),
  });
  const queueWatch = tracker.watch({
    deadline: (item) => deadlineOf(item.kind, options.deadlines),
    stuck: reportStuck(options),
  });
  const tracked = (path: string, forge: Forge) => {
    if (forge.quota) readers.set(path, () => forge.quota?.());
    return forge;
  };
  return { tracker, heartbeat, queueWatch, tracked, reserved: reservations() };
}
