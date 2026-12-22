import { eventKinds, type RunEvent } from '@tolva/core';
import type { LogView } from '../../log/index.ts';
import { noLinks, subjectLink, type ForgeLinks } from './forge-links.ts';
import { href, html, link, raw, time, type Html } from './html.ts';
import { notice, table } from './parts.ts';
import { readCommand, type Read } from './read.ts';
import { summaryOf } from './log-summary.ts';
import type { View } from './view.ts';

/** The filters the explorer passes on to `operate:log`, as query parameters of the same names. */
export const logFilters = ['repo', 'kind', 'subject', 'command', 'since', 'limit'] as const;

const defaultLimit = '100';

/** The run log, filtered by repository, kind, subject, command, and time. */
export const logView: View = {
  path: '/log',
  label: 'Run log',
  async render({ ctx, query, forge }) {
    const values = filterValues(query);
    const flags = logFilters.flatMap((name) => (values[name] ? [`--${name}`, values[name]] : []));
    const [read, links] = await Promise.all([
      readCommand<LogView>(ctx, ['operate:log', ...flags]),
      forge,
    ]);
    return { title: 'Run log', body: html`${filterForm(values)}${logBody(read, values, links)}` };
  },
};

export function filterValues(query: URLSearchParams): Record<(typeof logFilters)[number], string> {
  const value = (name: string) => query.get(name)?.trim() ?? '';
  const values = Object.fromEntries(logFilters.map((name) => [name, value(name)]));
  return { ...values, limit: values.limit || defaultLimit } as Record<
    (typeof logFilters)[number],
    string
  >;
}

function filterForm(values: Record<string, string>): Html {
  const field = (name: string, label: string, attrs: string) =>
    html`<div>
      <label for="f-${name}">${label}</label
      ><input id="f-${name}" name="${name}" value="${values[name] ?? ''}" ${raw(attrs)} />
    </div>`;
  const option = (kind: string) =>
    html`<option${kind === values.kind ? raw(' selected') : ''}>${kind}</option>`;
  return html`<form class="filters" method="get" action="/log" aria-label="Filter the run log">
    ${field('repo', 'Repository', ' placeholder="owner/name" autocomplete="off"')}
    <div>
      <label for="f-kind">Kind</label
      ><select id="f-kind" name="kind">
        <option value="">Any</option>
        ${eventKinds.map(option)}
      </select>
    </div>
    ${field('subject', 'Subject', ' placeholder="pull/12" autocomplete="off"')}
    ${field('command', 'Command', ' placeholder="stage:verify" autocomplete="off"')}
    ${field('since', 'Since', ' type="date"')}
    ${field('limit', 'Limit', ' type="number" min="1" max="5000"')}
    <button type="submit" class="primary">Filter</button>
  </form>`;
}

export function logBody(
  read: Read<LogView>,
  values: Record<string, string>,
  links = noLinks,
): Html {
  if (!read.ok) return notice(`Could not read the run log: ${read.error}`);
  const { events } = read.result;
  const more =
    events.length >= Number(values.limit)
      ? html`<p>
          ${link(href('/log', { ...values, limit: Number(values.limit) * 2 }), 'Show more')}
        </p>`
      : '';
  return html`<p class="muted" role="status">${events.length} events, newest first.</p>
    ${table({
      caption: 'Run log events',
      head: ['At', 'Repository', 'Subject', 'Kind', 'What', 'Payload'],
      rows: events.map((event) => eventRow(event, links)),
      none: 'Nothing recorded matches these filters.',
    })}${more}`;
}

function eventRow(event: RunEvent, links: ForgeLinks): Html[] {
  const { subject } = event;
  const subjectText = 'number' in subject ? `${subject.kind}/${subject.number}` : subject.kind;
  return [
    time(event.at),
    link(href('/', { repo: event.repo }), event.repo),
    subjectLink(links, event.repo, subject, subjectText),
    html`<code>${event.kind}</code>`,
    html`${summaryOf(event)}`,
    html`<details>
      <summary>JSON</summary>
      <pre>${JSON.stringify(event.payload, null, 2)}</pre>
    </details>`,
  ];
}
