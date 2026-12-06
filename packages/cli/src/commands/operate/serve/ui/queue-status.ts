import { workSubjectText, type SubscriptionRow, type WorkSubject } from '@tolva/core';
import { href, html, link, time, type Html } from './html.ts';
import { badge, notice, section, stats, table } from './parts.ts';

interface Item {
  repo: string;
  kind: string;
  subject: WorkSubject;
  startedAt?: string;
  deadlineAt?: string | null;
  reason?: string;
  until?: string;
}

export interface Daemon {
  pid: number;
  state: string;
  alive: boolean;
  loops: string[];
  passes: number;
  lastPassAt: string | null;
  heartbeatAt: string;
  errors: number;
  queue: Item[];
  running: Item[];
  stuck: Item[];
  limited: Item[];
  quotas: { key: string; limit: number; remaining: number; resetAt: string }[];
}

/** The fields of `operate:status`'s result the scheduler page shows. */
export interface SchedulerStatus {
  daemon: Daemon | null;
  budgets: {
    scope: string;
    period?: 'day' | 'month';
    spent: { calls: number; costUsd: number };
    limit: { calls: number | null; costUsd: number | null };
  }[];
  subscription?: SubscriptionRow[];
}

/** What runs, waits, is stuck, and is held back now, counted first. */
export function schedulerSections(status: SchedulerStatus): Html {
  const { daemon } = status;
  if (!daemon)
    return notice('No daemon has run on this machine; start it with tolva operate:daemon.');
  return html`${stats([
    ['Running', daemon.running.length],
    ['Waiting', daemon.queue.length],
    ['Stuck', daemon.stuck.length],
    ['Held back now', daemon.limited.length],
    ['Daemon', badge(daemon.alive ? daemon.state : 'stopped')],
  ])}
  ${itemSection('Running', daemon.running, 'Nothing is running.')}
  ${itemSection('Stuck', daemon.stuck, 'Nothing ran past its deadline.')}
  ${itemSection('Waiting', daemon.queue, 'The queue is empty.')}
  ${itemSection('Held back now', daemon.limited, 'Nothing is held back.')}`;
}

/** The result has the shape these pages know; anything else is shown field by field. */
export function isScheduler(result: unknown): result is SchedulerStatus {
  const value = result as Partial<SchedulerStatus> | null;
  return Array.isArray(value?.budgets) && value?.daemon !== undefined;
}

function itemSection(title: string, items: Item[], none: string): Html {
  return section(
    title,
    table({
      caption: title,
      head: ['Work', 'Subject', 'Since', 'Deadline or reason'],
      rows: items.map((item) => [
        html`<code>${item.kind}</code>`,
        subjectLink(item),
        time(item.startedAt ?? item.until),
        item.reason ?? (item.deadlineAt ? time(item.deadlineAt) : '-'),
      ]),
      none,
    }),
  );
}

function subjectLink({ repo, subject }: Item): Html {
  const text = workSubjectText(repo, subject);
  return subject.kind === 'pull'
    ? link(href('/pull', { repo, number: subject.number }), text)
    : html`${text}`;
}
