import type { Notification, NotificationItem, NotificationReason } from '@tolva/plugin';
import type { EventPayload } from '../events/event-payloads.ts';
import type { EventDraft, RunEvent } from '../events/run-event.ts';
import type { PendingItem } from './items.ts';
import { digestDue, inQuietHours, intervalDue, type NotificationSchedule } from './schedule.ts';

/** One message to send to a channel and the items it covers. */
export interface Send {
  notification: Notification;
  items: PendingItem[];
}

/** Failed sends of one item to one channel before tolva stops retrying it. */
export const notificationAttempts = 3;

/**
 * What to send to one channel now: nothing in quiet hours; in digest mode one message with every
 * pending item once the digest is due; on a paced channel one message with every pending item once
 * its interval has passed; otherwise one message per pending item.
 */
export function sendsDue(
  now: Date,
  schedule: NotificationSchedule,
  channel: string,
  items: readonly PendingItem[],
  sent: readonly RunEvent[],
): Send[] {
  if (inQuietHours(now, schedule)) return [];
  const records = sent.flatMap((event) =>
    event.kind === 'notification' && event.payload.channel === channel ? [event] : [],
  );
  const pending = items.filter((pending) => isPending(pending.item.key, records));
  if (schedule.digest === 'daily')
    return digestOf(pending, digestDue(now, schedule, lastDigest(records)));
  if (schedule.interval === undefined) return pending.map((item) => sendOf([item], false));
  const due = intervalDue(now, schedule.interval, lastSent(records));
  return pending.length === 1 && due ? [sendOf(pending, false)] : digestOf(pending, due);
}

function digestOf(pending: PendingItem[], due: boolean): Send[] {
  return pending.length > 0 && due ? [sendOf(pending, true)] : [];
}

/** The `notification` events for one send to one channel. */
export function notificationEvents(
  send: Send,
  channel: { name: string; notifier: string },
  failure?: string,
): EventDraft[] {
  return send.items.map(({ item, subject, version }) => ({
    ...{ repo: item.repo, subject, version, kind: 'notification' as const },
    payload: payloadOf(item, channel, send.notification.digest, failure),
  }));
}

const headlines: Record<NotificationReason, string> = {
  decision: 'needs a decision',
  escalation: 'needs a person',
  budget: 'model budget spent',
  learn: 'a learned suppression waits for review',
  daemon: 'daemon stopped',
};

function sendOf(items: PendingItem[], digest: boolean): Send {
  const listed = items.map((pending) => pending.item);
  return { notification: { title: titleOf(listed, digest), digest, items: listed }, items };
}

function titleOf(items: readonly NotificationItem[], digest: boolean): string {
  const [first] = items;
  if (!digest && first) return `${first.repo} ${first.subject} ${headlines[first.reason]}`;
  return `tolva: ${items.length} ${items.length === 1 ? 'thing needs' : 'things need'} you`;
}

function isPending(key: string, records: readonly NotificationRecord[]) {
  const mine = records.filter((record) => record.payload.key === key);
  const failed = mine.filter((record) => record.payload.outcome === 'failed').length;
  return !mine.some((record) => record.payload.outcome === 'sent') && failed < notificationAttempts;
}

type NotificationRecord = Extract<RunEvent, { kind: 'notification' }>;

function lastDigest(records: readonly NotificationRecord[]) {
  return lastSent(records.filter((record) => record.payload.digest));
}

function lastSent(records: readonly NotificationRecord[]) {
  return records
    .filter((record) => record.payload.outcome === 'sent')
    .map((record) => record.at)
    .sort()
    .at(-1);
}

function payloadOf(
  item: NotificationItem,
  channel: { name: string; notifier: string },
  digest: boolean,
  failure: string | undefined,
): EventPayload<'notification'> {
  return {
    ...{ key: item.key, reason: item.reason, channel: channel.name, notifier: channel.notifier },
    outcome: failure === undefined ? 'sent' : 'failed',
    ...(digest && { digest }),
    ...(failure !== undefined && { error: failure }),
  };
}
