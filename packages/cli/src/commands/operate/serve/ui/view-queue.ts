import type { LogView } from '../../log/index.ts';
import { noLinks, subjectLink } from './forge-links.ts';
import { href, html, link, time, type Html } from './html.ts';
import { notice, section, table } from './parts.ts';
import { ofKind } from './pull-model.ts';
import { readCommand, repoFlag, type Read } from './read.ts';
import { valueTree } from './value-tree.ts';
import { schedulerSections, type SchedulerStatus } from './queue-status.ts';
import type { View } from './view.ts';

/**
 * The scheduler: its queue, limits, and quota as `operate:status` reports them (when this build
 * has that command), and the work admission held back recently, from `work/limited` events.
 */
export const queueView: View = {
  path: '/queue',
  label: 'Queue',
  async render({ ctx, repo, forge }) {
    const [status, limited, links] = await Promise.all([
      readCommand<SchedulerStatus>(ctx, ['operate:status']),
      readCommand<LogView>(ctx, [
        'operate:log',
        '--kind',
        'work/limited',
        '--limit',
        '200',
        ...repoFlag(repo),
      ]),
      forge,
    ]);
    return {
      title: 'Scheduler',
      body: html`${statusBody(status, links)}${limitedBody(limited, links)}`,
      refresh: 30,
    };
  },
};

export function statusBody(read: Read<SchedulerStatus>, links = noLinks): Html {
  if (read.ok)
    return isScheduler(read.result)
      ? schedulerSections(read.result, links)
      : valueTree(read.result);
  const why = read.missing
    ? 'The live queue, limits, and quota appear here once the daemon reports them through operate:status.'
    : `Could not read the scheduler's status: ${read.error}`;
  return section('Queue, limits, and quota', notice(why));
}

/** The result has the shape this page knows; anything else is shown field by field. */
function isScheduler(result: unknown): result is SchedulerStatus {
  const value = result as Partial<SchedulerStatus> | null;
  return Array.isArray(value?.budgets) && value?.daemon !== undefined;
}

export function limitedBody(read: Read<LogView>, links = noLinks): Html {
  if (!read.ok) return section('Held back', notice(`Could not read the run log: ${read.error}`));
  const events = ofKind(read.result.events, 'work/limited');
  return section(
    'Held back',
    table({
      caption: 'Work held back',
      head: ['At', 'Repository', 'Subject', 'Work', 'Why'],
      rows: events.map((event) => [
        time(event.at),
        link(href('/', { repo: event.repo }), event.repo),
        event.subject.number === undefined
          ? event.subject.kind
          : subjectLink(links, event.repo, event.subject, `#${event.subject.number}`),
        html`<code>${event.payload.kind}</code>`,
        event.payload.reason,
      ]),
      none: 'Nothing was held back recently.',
    }),
    'Each time admission held an item back for a new reason: a hold, a budget, or a rate limit.',
  );
}
