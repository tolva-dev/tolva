import {
  notificationEvents,
  notificationItems,
  sendsDue,
  type EventDraft,
  type EventKind,
  type EventReader,
  type NotificationSchedule,
  type RunEvent,
  type Send,
} from '@tolva/core';
import type { Channel } from './channels.ts';

/** What notifying reads and writes: the run log, the owner's channels and schedule, and a clock. */
export interface NotifySources {
  read: EventReader;
  record(draft: EventDraft): void;
  log(event: Record<string, unknown>): void;
  channels: readonly Channel[];
  schedule: NotificationSchedule;
  /** Logs what would be sent and sends and records nothing. */
  dryRun: boolean;
  fetch: typeof fetch;
  now(): Date;
}

/** How far back the run log is read for items; older ones are never sent. */
export const lookbackDays = 7;

const kinds: EventKind[] = [
  'decision/asked',
  'decision/resolved',
  'write',
  'work/limited',
  'notification',
  'daemon/exit',
];

/**
 * Sends what is due to every channel and records one `notification` event per item and channel,
 * so the next call sends each item once. Notifications are not forge writes: they go to the
 * owner's own channels, so the writer, the hold, and the write limits do not apply.
 */
export function createNotify(sources: NotifySources): () => Promise<void> {
  return async () => {
    if (sources.channels.length === 0) return;
    const now = sources.now();
    const events = recent(sources.read, now);
    const items = notificationItems(events);
    const due = (channel: Channel) =>
      sendsDue(now, scheduleOf(sources, channel), channel.name, items, events);
    await Promise.all(sources.channels.map((channel) => sendAll(channel, due(channel), sources)));
  };
}

function scheduleOf(sources: NotifySources, channel: Channel): NotificationSchedule {
  return { ...sources.schedule, interval: channel.interval };
}

function recent(read: EventReader, now: Date): RunEvent[] {
  const since = new Date(now.getTime() - lookbackDays * 86_400_000).toISOString();
  return kinds.flatMap((kind) => read({ kind, since, limit: 10_000 }));
}

async function sendAll(channel: Channel, sends: Send[], sources: NotifySources): Promise<void> {
  for (const send of sends) await sendOne(channel, send, sources);
}

async function sendOne(channel: Channel, send: Send, sources: NotifySources): Promise<void> {
  const names = { name: channel.name, notifier: channel.notifier.id };
  const line = { event: 'notify', channel: channel.name, title: send.notification.title };
  if (sources.dryRun) return sources.log({ ...line, dryRun: true });
  const context = { config: channel.config, fetch: sources.fetch };
  const failure = await channel.notifier.send(send.notification, context).then(
    () => undefined,
    (error: unknown) => masked(String(error instanceof Error ? error.message : error), channel),
  );
  sources.log(failure === undefined ? line : { ...line, event: 'error', message: failure });
  notificationEvents(send, names, failure).forEach((draft) => sources.record(draft));
}

/** The message with every configured string (a URL, a secret) replaced, so none reaches a log. */
export function masked(message: string, channel: Channel): string {
  return Object.values(channel.config)
    .filter((value): value is string => typeof value === 'string' && value.length >= 4)
    .reduce((text, value) => text.split(value).join('***'), message);
}
