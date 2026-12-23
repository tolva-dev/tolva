import type { LogView } from '../../log/index.ts';
import { waitingReads } from '../../waiting/read.ts';
import { reasonTitles } from '../../waiting/reasons.ts';
import { byReason, waitingPulls, type WaitingPull } from '../../waiting/waiting.ts';
import { noLinks, subjectLink, type ForgeLinks } from './forge-links.ts';
import { href, html, link, time, type Html } from './html.ts';
import { empty, notice, section, table } from './parts.ts';
import { readCommand, repoFlag, type Read, type Reader } from './read.ts';

/** The open pull requests that need a person, from the run log's newest stage results. */
export async function readWaitingPulls(
  ctx: Reader,
  repo: string | undefined,
  now = new Date(),
): Promise<Read<WaitingPull[]>> {
  const reads = await Promise.all(waitingReads.map((each) => readEvents(ctx, each, repo)));
  const failed = reads.find((read) => !read.ok);
  if (failed && !failed.ok) return failed;
  const events = reads.flatMap((read) => (read.ok ? read.result.events : []));
  return { ok: true, result: waitingPulls(events, now) };
}

/** One table per reason a pull request waits, each with its forge link and what to do. */
export function waitingSection(
  read: Read<WaitingPull[]>,
  repo: string | undefined,
  links: ForgeLinks = noLinks,
): Html {
  const intro =
    'Every open pull request that needs a person, by why: the newest Land, Review, and Revise results tolva recorded.';
  if (!read.ok)
    return section('Waiting for you', notice(`Could not read the run log: ${read.error}`));
  if (read.result.length === 0)
    return section('Waiting for you', empty('No pull request is waiting for you.'), intro);
  const groups = byReason(read.result).map(([reason, pulls]) =>
    table({
      caption: `${reasonTitles[reason]} (${pulls.length})`,
      head: ['Pull request', ...(repo ? [] : ['Repository']), 'Why', 'What to do', 'Since'],
      rows: pulls.map((pull) => row(pull, repo, links)),
      none: '',
      titled: true,
    }),
  );
  return section('Waiting for you', groups, intro);
}

function row(pull: WaitingPull, repo: string | undefined, links: ForgeLinks): Html[] {
  const where = subjectLink(
    links,
    pull.repo,
    { kind: 'pull', number: pull.number },
    `#${pull.number}`,
  );
  const action =
    pull.reason === 'decision'
      ? link(href('/decisions', { repo: pull.repo }), pull.action)
      : html`${pull.action}`;
  return [
    where,
    ...(repo ? [] : [link(href('/', { repo: pull.repo }), pull.repo)]),
    html`${pull.detail}`,
    action,
    time(pull.since),
  ];
}

function readEvents(ctx: Reader, read: (typeof waitingReads)[number], repo: string | undefined) {
  const command = 'command' in read ? ['--command', read.command] : [];
  const argv = ['--kind', read.kind, ...command, '--limit', String(read.limit), ...repoFlag(repo)];
  return readCommand<LogView>(ctx, ['operate:log', ...argv]);
}
