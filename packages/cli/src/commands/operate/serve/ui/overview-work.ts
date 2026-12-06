import type { RunEvent } from '@tolva/core';
import type { OpenEntry } from '../../decisions/live.ts';
import { noLinks, subjectLink, type ForgeLinks } from './forge-links.ts';
import { href, html, link, time, type Html } from './html.ts';
import { badge, empty, section, table } from './parts.ts';
import { ofKind, type EventOf } from './pull-model.ts';

/** The outcome word for each exit code a command run records. */
export const outcomes = ['ok', 'negative', 'error', 'waiting'];

/** Open decisions and each pull request's latest command and verdict. */
export function openWorkSection(
  repo: string,
  decisions: OpenEntry[],
  events: RunEvent[],
  links = noLinks,
): Html {
  const asked =
    decisions.length === 0
      ? empty('No decision is waiting for you.')
      : html`<p>
          ${link(href('/decisions', { repo }), `${decisions.length} decisions wait for you`)}:
          ${decisions
            .slice(0, 5)
            .map((d, index) => html`${index > 0 ? ', ' : ''}${askedOn(links, d)} ${d.topic}`)}
        </p>`;
  return section('Open work', [asked, pullTable(repo, events, links)]);
}

function askedOn(links: ForgeLinks, decision: OpenEntry): Html {
  const kind = decision.where.startsWith('pull/') ? 'pull' : 'issue';
  return subjectLink(
    links,
    decision.repo,
    { kind, number: decision.number },
    `#${decision.number}`,
  );
}

function pullTable(repo: string, events: RunEvent[], links: ForgeLinks): Html {
  const verdicts = latestByPull(ofKind(events, 'verdict'));
  const runs = latestByPull(ofKind(events, 'command/run'));
  return table({
    caption: 'Pull requests',
    head: ['Pull request', 'Verdict', 'Last command', 'Outcome', 'At'],
    rows: [...runs.entries()].map(([number, run]) => [
      subjectLink(links, repo, { kind: 'pull', number }, `#${number}`),
      verdicts.has(number)
        ? badge(verdicts.get(number)?.payload.verdict)
        : html`<span class="muted">-</span>`,
      html`<code>${run.payload.command}</code>`,
      badge(outcomes[run.payload.code] ?? String(run.payload.code)),
      time(run.at),
    ]),
    none: 'Nothing has run on a pull request yet.',
  });
}

/** The newest event per pull request, in the order their newest events came. */
function latestByPull<E extends EventOf<'verdict' | 'command/run'>>(events: E[]): Map<number, E> {
  return events.reduce((latest, event) => {
    const number = event.subject.kind === 'pull' ? event.subject.number : undefined;
    if (number !== undefined && !latest.has(number)) latest.set(number, event);
    return latest;
  }, new Map<number, E>());
}

/** Each repository the run log names, with its newest command. */
export function repositoriesSection(events: RunEvent[], decisions: OpenEntry[]): Html {
  const latest = ofKind(events, 'command/run').reduce(
    (map, event) => (map.has(event.repo) ? map : map.set(event.repo, event)),
    new Map<string, EventOf<'command/run'>>(),
  );
  const cards = [...latest.values()].map(
    (event) =>
      html`<article class="card">
        <h3>${link(href('/', { repo: event.repo }), event.repo)}</h3>
        <p class="muted">Last ran <code>${event.payload.command}</code> ${time(event.at)}</p>
        <p>${decisions.filter((d) => d.repo === event.repo).length} decisions waiting</p>
      </article>`,
  );
  return section(
    'Repositories',
    cards.length === 0
      ? empty('The run log names no repository yet; start operate:daemon.')
      : html`<div class="cards">${cards}</div>`,
  );
}
