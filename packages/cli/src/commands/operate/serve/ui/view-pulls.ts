import type { RunEvent } from '@tolva/core';
import type { LogView } from '../../log/index.ts';
import { href, html, link, time, type Html } from './html.ts';
import { outcomes } from './overview-work.ts';
import { badge, notice, section, stats, table } from './parts.ts';
import { readCommand, repoFlag, type Reader } from './read.ts';
import { subjectRows, type SubjectRow } from './subject-rows.ts';
import type { View } from './view.ts';

const kinds = [
  ['command/run', '3000'],
  ['verdict', '2000'],
  ['pull/outcome', '2000'],
] as const;

/** The pull requests and issues tolva works on: what is open, where each stands, and what settled. */
export const pullsView: View = {
  path: '/pulls',
  label: 'Pull requests and issues',
  async render({ ctx, repo }) {
    const events = await readEvents(ctx, repo);
    return {
      title: 'Pull requests and issues',
      lede: 'Every pull request and issue a tolva command ran on, newest work first; open ones until the forge records an outcome.',
      body: events ? pullsBody(subjectRows(events), repo) : notice('Could not read the run log.'),
      refresh: 60,
    };
  },
};

export function pullsBody(rows: SubjectRow[], repo: string | undefined): Html {
  const pulls = rows.filter((row) => row.kind === 'pull');
  const open = pulls.filter((row) => row.state === 'open');
  const settled = pulls.filter((row) => row.state !== 'open');
  const issues = rows.filter((row) => row.kind === 'issue');
  return html`${stats([
    ['Open pull requests', open.length],
    ['Merged', settled.filter((row) => row.state === 'merged').length],
    ['Closed or reverted', settled.filter((row) => row.state !== 'merged').length],
    ['Issues', issues.length],
  ])}
  ${section('Open pull requests', subjectTable('Open pull requests', open, repo, 'No pull request is open.'))}
  ${section('Issues', subjectTable('Issues', issues, repo, 'No issue has been worked on.'))}
  ${section('Settled pull requests', subjectTable('Settled pull requests', settled, repo, 'No pull request has settled yet.'))}`;
}

function subjectTable(
  caption: string,
  rows: SubjectRow[],
  repo: string | undefined,
  none: string,
): Html {
  const where = repo ? [] : ['Repository'];
  const settled = rows.some((row) => row.state !== 'open');
  return table({
    caption,
    head: [
      'Number',
      ...where,
      ...(settled ? ['State'] : []),
      'Verdict',
      'Last command',
      'Outcome',
      'Runs',
      'Last run',
    ],
    rows: rows.map((row) => [
      subjectCell(row),
      ...(repo ? [] : [link(href('/', { repo: row.repo }), row.repo)]),
      ...(settled ? [badge(row.state)] : []),
      row.verdict ? badge(row.verdict) : html`<span class="muted">-</span>`,
      html`<code>${row.lastCommand}</code>`,
      badge(outcomes[row.lastCode] ?? String(row.lastCode)),
      row.runs,
      time(row.lastAt),
    ]),
    none,
  });
}

function subjectCell(row: SubjectRow): Html {
  return row.kind === 'pull'
    ? link(href('/pull', { repo: row.repo, number: row.number }), `#${row.number}`)
    : html`#${row.number}`;
}

async function readEvents(ctx: Reader, repo: string | undefined): Promise<RunEvent[] | undefined> {
  const reads = await Promise.all(
    kinds.map(([kind, limit]) =>
      readCommand<LogView>(ctx, [
        'operate:log',
        '--kind',
        kind,
        '--limit',
        limit,
        ...repoFlag(repo),
      ]),
    ),
  );
  if (reads.some((read) => !read.ok)) return undefined;
  return reads.flatMap((read) => (read.ok ? read.result.events : []));
}
