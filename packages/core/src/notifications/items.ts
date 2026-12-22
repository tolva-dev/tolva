import type { NotificationItem } from '@tolva/plugin';
import { subjectText } from '../decisions/decisions.ts';
import type { EventKind } from '../events/event-payloads.ts';
import type { RunEvent } from '../events/run-event.ts';
import { repositorySubject, type Subject } from '../events/subjects.ts';
import { needsHumanLabel } from '../flow/labels.ts';
import { spentScope } from '../limits/spent.ts';

/** An item to tell the owner about, with the envelope its `notification` events carry. */
export interface PendingItem {
  item: NotificationItem;
  subject: Subject;
  version: string | null;
  /** The decision it asks, so a resolved one is not sent. */
  decision?: string;
}

/**
 * What waits for a person in these run log events, oldest first, one per key: decisions asked and
 * not resolved since, `tolva:needs-human` escalations, learn pull requests, spent budgets, and a
 * daemon that failed or died.
 */
export function notificationItems(events: readonly RunEvent[]): PendingItem[] {
  const resolved = resolvedAt(events);
  const items = [...events]
    .sort((a, b) => a.at.localeCompare(b.at))
    .flatMap((event) => itemsOf(event))
    .filter(({ item, decision }) => !decision || (resolved.get(decision) ?? '') < item.at);
  return items.filter(
    (pending, index) => items.findIndex((other) => other.item.key === pending.item.key) === index,
  );
}

type Reader<K extends EventKind> = (event: Extract<RunEvent, { kind: K }>) => PendingItem[];

const readers: { [K in EventKind]?: Reader<K> } = {
  'decision/asked': (event) => {
    const { id, question, where, about } = event.payload;
    const key = `decision/${id}/${event.version ?? ''}`;
    const item = { ...base(event, key, 'decision'), subject: about, text: question, where };
    return [{ ...envelope(event), item, decision: id }];
  },
  write: (event) => [...escalation(event), ...learn(event)],
  'work/limited': (event) => {
    const scope = spentScope(event.payload.reason);
    if (scope === undefined) return [];
    const who = scope === 'the machine' ? 'machine' : `${event.repo}/${scope}`;
    const period = event.at.slice(0, event.payload.reason.startsWith('monthly') ? 7 : 10);
    const key = `budget/${period}/${who}`;
    const item = {
      ...base(event, key, 'budget'),
      subject: 'repository',
      text: event.payload.reason,
    };
    return [{ item, subject: repositorySubject, version: null }];
  },
  'daemon/exit': (event) => {
    const { reason, pid, message } = event.payload;
    if (reason !== 'error' && reason !== 'crashed') return [];
    const text = reason === 'error' ? `the daemon failed: ${message ?? 'unknown error'}` : crashed;
    const item = {
      ...base(event, `daemon/${pid}/${event.at}`, 'daemon'),
      subject: 'repository',
      text,
    };
    return [{ item, subject: repositorySubject, version: null }];
  },
};

const crashed = 'the daemon died without stopping (killed, out of memory, or the machine stopped)';

function itemsOf(event: RunEvent): PendingItem[] {
  const read = readers[event.kind] as ((event: RunEvent) => PendingItem[]) | undefined;
  return read ? read(event) : [];
}

function escalation(event: Extract<RunEvent, { kind: 'write' }>): PendingItem[] {
  const { kind, outcome, payload, source } = event.payload;
  const added = kind === 'label' && Array.isArray(payload.add) ? payload.add : [];
  if (outcome !== 'applied' || !added.includes(needsHumanLabel)) return [];
  const subject = subjectText(event.subject);
  const key = `escalation/${event.repo}/${subject}/${event.version ?? event.id}`;
  const text = `${source.command} stopped and needs a person`;
  return [{ ...envelope(event), item: { ...base(event, key, 'escalation'), subject, text } }];
}

function learn(event: Extract<RunEvent, { kind: 'write' }>): PendingItem[] {
  const { kind, outcome, number, source } = event.payload;
  if (kind !== 'pull-open' || outcome !== 'applied' || source.command !== 'stage:learn') return [];
  const subject: Subject = number === undefined ? repositorySubject : { kind: 'pull', number };
  const key = `learn/${event.repo}/${number ?? event.id}`;
  const text = 'a learned suppression waits for review';
  const item = { ...base(event, key, 'learn'), subject: subjectText(subject), text };
  return [{ item, subject, version: null }];
}

function base(event: RunEvent, key: string, reason: NotificationItem['reason']) {
  return { key, reason, repo: event.repo, at: event.at };
}

function envelope(event: RunEvent) {
  return { subject: event.subject, version: event.version };
}

function resolvedAt(events: readonly RunEvent[]): Map<string, string> {
  const resolutions = events.flatMap((event) =>
    event.kind === 'decision/resolved' ? [[event.payload.id, event.at] as const] : [],
  );
  return resolutions.reduce(
    (latest, [id, at]) => (at > (latest.get(id) ?? '') ? latest.set(id, at) : latest),
    new Map<string, string>(),
  );
}
