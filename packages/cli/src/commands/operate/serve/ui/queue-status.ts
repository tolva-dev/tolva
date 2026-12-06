import { workSubjectText, type SubscriptionRow, type WorkSubject } from '@tolva/core';
import { href, html, link, time, type Html } from './html.ts';
import { badge, empty, section, stats, table } from './parts.ts';
import { windowsSection } from './subscription-parts.ts';

interface Item {
  repo: string;
  kind: string;
  subject: WorkSubject;
  startedAt?: string;
  deadlineAt?: string | null;
  reason?: string;
  until?: string;
}

interface Daemon {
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

/** The daemon's state, its forge quotas, subscription windows, and model budgets, and what runs, waits, and is held. */
export function schedulerSections(status: SchedulerStatus): Html {
  const { daemon } = status;
  if (!daemon)
    return html`${section('Daemon', empty('No daemon has run on this machine.'))}${limitSections(status)}`;
  return html`${section(
    'Daemon',
    stats([
      ['State', badge(daemon.alive ? daemon.state : 'stopped')],
      ['Passes', daemon.passes],
      ['Last pass', time(daemon.lastPassAt)],
      ['Errors', daemon.errors],
      ['Loops', daemon.loops.join(', ')],
    ]),
  )}
  ${quotaSection(daemon.quotas)}${limitSections(status)}
  ${itemSection('Running', daemon.running, 'Nothing is running.')}
  ${itemSection('Stuck', daemon.stuck, 'Nothing ran past its deadline.')}
  ${itemSection('Waiting', daemon.queue, 'The queue is empty.')}
  ${itemSection('Held back now', daemon.limited, 'Nothing is held back.')}`;
}

function quotaSection(quotas: Daemon['quotas']): Html {
  return section(
    'Forge quota',
    table({
      caption: 'Forge quota',
      head: ['Credential', 'Left', 'Resets'],
      rows: quotas.map((q) => [
        q.key,
        html`<meter min="0" max="${q.limit}" value="${q.remaining}" aria-hidden="true"></meter>
          ${q.remaining} of ${q.limit}`,
        time(q.resetAt),
      ]),
      none: 'No forge quota reported yet.',
    }),
  );
}

function limitSections(status: SchedulerStatus): Html {
  return html`${windowsSection(status.subscription ?? [])}${budgetsSection(status)}`;
}

function budgetsSection({ budgets }: SchedulerStatus): Html {
  const of = (spent: number, limit: number | null) =>
    limit === null ? `${spent}` : `${spent} of ${limit}`;
  return section(
    'Model budgets',
    table({
      caption: 'Model budgets',
      head: ['Scope', 'Period', 'Calls', 'Metered cost (USD)'],
      rows: budgets.map((b) => [
        b.scope,
        b.period === 'month' ? 'this month' : 'today',
        of(b.spent.calls, b.limit.calls),
        of(b.spent.costUsd, b.limit.costUsd),
      ]),
      none: 'No budget is configured.',
    }),
  );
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
