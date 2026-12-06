import { href, html, raw, type Html } from './html.ts';
import { outcomes } from './overview-work.ts';
import { badge } from './parts.ts';
import { byOwner, type RepoEntry } from './repo-catalog.ts';

export interface PickerOptions {
  repo: string | undefined;
  repos: RepoEntry[];
  /** Where a choice leads: the same page, or the overview for a page about one item. */
  action: string;
  now: Date;
}

/**
 * The repository selector: a disclosure listing each owner's repositories with their open work,
 * waiting decisions, and last run, and a field that filters them (with the script) or takes any
 * `owner/name` (without it).
 */
export function repoPicker({ repo, repos, action, now }: PickerOptions): Html {
  return html`<details class="picker" id="picker">
    <summary>
      <span class="picker-kicker">Repository</span>
      <span class="picker-current">${repo ?? 'All repositories'}</span>
    </summary>
    <div class="picker-panel">
      <form class="repo" method="get" action="${action}" role="search">
        <label for="repo" class="sr-only">Find a repository</label>
        <input
          id="repo"
          name="repo"
          type="search"
          placeholder="Filter, or type owner/name"
          autocomplete="off"
          spellcheck="false"
          aria-controls="picker-list"
        />
        <button type="submit">Show</button>
      </form>
      <ul class="picker-list" id="picker-list" aria-label="Repositories">
        <li>${choice(href(action), 'All repositories', repo === undefined, raw(''))}</li>
        ${byOwner(repos).map(
          (group) =>
            html`<li class="picker-group">
              <p class="picker-owner">
                <span>${group.owner}</span><span>${group.repos.length}</span>
              </p>
              <ul>
                ${group.repos.map((entry) => html`<li>${repoChoice(entry, repo, action, now)}</li>`)}
              </ul>
            </li>`,
        )}
      </ul>
      <p class="picker-none empty" hidden>No repository matches; press Show to open it anyway.</p>
    </div>
  </details>`;
}

function repoChoice(entry: RepoEntry, repo: string | undefined, action: string, now: Date): Html {
  return choice(
    href(action, { repo: entry.repo }),
    entry.name,
    entry.repo === repo,
    facts(entry, now),
    entry.repo,
  );
}

function choice(target: string, name: string, current: boolean, detail: Html, repo = ''): Html {
  return html`<a
    class="picker-choice"
    href="${target}"
    data-repo="${repo}"
    ${current ? raw(' aria-current="true"') : ''}
    ><span class="picker-name">${name}</span>${detail}</a
  >`;
}

function facts(entry: RepoEntry, now: Date): Html {
  const { open, decisions, lastRun, lastVerdict } = entry;
  const last = lastVerdict
    ? html`${badge(lastVerdict.verdict)} ${ago(lastVerdict.at, now)}`
    : html`<code>${lastRun.command}</code> ${badge(outcomes[lastRun.code] ?? String(lastRun.code))}
        ${ago(lastRun.at, now)}`;
  return html`<span class="picker-facts">
    <span class="${open ? '' : 'muted'}">${open} open</span>
    <span class="${decisions ? 'picker-waiting' : 'muted'}"
      >${decisions} ${decisions === 1 ? 'decision' : 'decisions'}</span
    >
    <span class="picker-last">${last}</span>
  </span>`;
}

const units: [string, number][] = [
  ['d', 86_400_000],
  ['h', 3_600_000],
  ['m', 60_000],
];

/** How long ago, in the largest whole unit, with the exact time on hover. */
export function ago(at: string, now: Date): Html {
  const elapsed = Math.max(0, now.getTime() - new Date(at).getTime());
  const unit = units.find(([, size]) => elapsed >= size);
  const text = unit ? `${Math.floor(elapsed / unit[1])}${unit[0]} ago` : 'just now';
  return html`<time datetime="${at}" title="${at}">${text}</time>`;
}
