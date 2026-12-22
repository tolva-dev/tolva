import { href, html, raw, type Html } from './html.ts';
import type { LayoutOptions } from './layout.ts';
import { isCurrent, navGroups, navHref, type NavGroup } from './nav.ts';
import { repoPicker } from './repo-picker.ts';

/** The mark on dark (sodium strokes, ice dot) or light (ink strokes, sodium dot), by theme. */
const mark = raw(
  '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path class="mark-line" d="M12 16 H52 L37 34 V46 H27 V34 Z" fill="none" stroke-width="4" stroke-linejoin="round"/><path class="mark-line" d="M19 24 H45" stroke-width="3" stroke-linecap="round"/><circle class="mark-dot" cx="32" cy="54" r="3.2"/></svg>',
);

export function brand(repo: string | undefined): Html {
  return html`<a class="brand" href="${href('/', { repo })}"
    >${mark}<span class="wordmark">tolva</span></a
  >`;
}

/** The sidebar: the brand, each scope's sections (the repository selector heads its own), and the theme switch. */
export function sidebar(options: LayoutOptions): Html {
  const { actions, token } = options;
  return html`<aside class="sidebar" id="sidebar">
    ${brand(options.repo)}
    <nav aria-label="Sections">${navGroups.map((group) => navGroup(group, options))}</nav>
    <div class="side-foot">
      ${
        actions && token === undefined
          ? html`<span class="token"
              ><label for="token">Action token</label
              ><input id="token" type="password" autocomplete="off"
            /></span>`
          : ''
      }
      <button type="button" class="theme" id="theme" aria-pressed="false" hidden>
        Light theme
      </button>
    </div>
  </aside>`;
}

function navGroup(group: NavGroup, options: LayoutOptions): Html {
  const { path, repo, scope, repoAction, repos, now } = options;
  const id = `nav-${group.scope}`;
  const action = scope === 'repository' ? (repoAction ?? path) : '/';
  return html`<div class="nav-group">
    <p class="nav-title" id="${id}">${group.label}</p>
    ${group.scope === 'repository' ? repoPicker({ repo, repos, action, now }) : ''}
    <ul aria-labelledby="${id}">
      ${group.items.map((item) => {
        const current = isCurrent(group.scope, item.path, path, repo);
        return html`<li>
          <a
            href="${navHref(group.scope, item.path, repo)}"
            ${current ? raw('aria-current="page"') : ''}
            >${item.label}</a
          >
        </li>`;
      })}
    </ul>
  </div>`;
}
