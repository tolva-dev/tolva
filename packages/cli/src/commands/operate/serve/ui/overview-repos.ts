import type { OpenEntry } from '../../decisions/live.ts';
import { noLinks, onForge, type ForgeLinks } from './forge-links.ts';
import { href, html, link, type Html } from './html.ts';
import { outcomes } from './overview-work.ts';
import { badge, empty, section, stats, table } from './parts.ts';
import type { RepoEntry } from './repo-catalog.ts';
import { ago } from './repo-picker.ts';

/** Every repository at a glance: totals first, then each repository's status, then what waits. */
export function repositoriesBody(
  entries: RepoEntry[],
  decisions: OpenEntry[],
  now: Date,
  links = noLinks,
): Html {
  if (entries.length === 0)
    return empty('The run log names no repository yet; start operate:daemon.');
  const waiting = (repo: string) => decisions.filter((d) => d.repo === repo).length;
  return html`${stats([
    ['Repositories', entries.length],
    ['Open pull requests', entries.reduce((sum, entry) => sum + entry.open, 0)],
    ['Decisions waiting', decisions.length],
    ['Last run', ago(newest(entries), now)],
  ])}
  ${section(
    'Repositories',
    table({
      caption: 'Repositories',
      head: ['Repository', 'Open', 'Decisions', 'Last verdict', 'Last command', 'Outcome', 'When'],
      rows: entries.map((entry) => [
        link(href('/', { repo: entry.repo }), entry.repo),
        entry.open,
        waiting(entry.repo),
        entry.lastVerdict ? badge(entry.lastVerdict.verdict) : html`<span class="muted">-</span>`,
        html`<code>${entry.lastRun.command}</code>`,
        badge(outcomes[entry.lastRun.code] ?? String(entry.lastRun.code)),
        ago(entry.lastRun.at, now),
      ]),
      none: '',
    }),
    'Open counts pull requests run on in the last two weeks with no outcome yet.',
  )}
  ${section('Decisions waiting for you', waitingList(decisions, links))}`;
}

function waitingList(decisions: OpenEntry[], links: ForgeLinks): Html {
  if (decisions.length === 0) return empty('Nothing is waiting for you.');
  return html`<ul>
      ${decisions
        .slice(0, 8)
        .map(
          (d) =>
            html`<li>
              ${link(href('/decisions', { repo: d.repo }), `${d.repo}#${d.number}`)}${onForge(
                links,
                d.repo,
                { kind: d.where.startsWith('pull/') ? 'pull' : 'issue', number: d.number },
                `${d.repo}#${d.number}`,
              )}
              ${d.question}
            </li>`,
        )}
    </ul>
    <p>
      ${link('/decisions', `Answer ${decisions.length === 1 ? 'it' : `all ${decisions.length}`} on the decisions page`)}
    </p>`;
}

function newest(entries: RepoEntry[]): string {
  return entries.map((entry) => entry.lastRun.at).reduce((a, b) => (a > b ? a : b));
}
