import { html, type Html } from './html.ts';
import { groupOf, type Scope } from './nav.ts';
import type { RepoEntry } from './repo-catalog.ts';
import { brand, sidebar } from './sidebar.ts';

export interface LayoutOptions {
  title: string;
  lede?: string | undefined;
  path: string;
  scope: Scope;
  repo: string | undefined;
  body: Html;
  actions: boolean;
  /** The action token, carried only by the page a loopback server serves. */
  token: string | undefined;
  /** Seconds between refreshes; none for a page that should hold still. */
  refresh?: number | undefined;
  /** Where the repository field leads: the same page, or the overview for a page about one item. */
  repoAction?: string | undefined;
  /** The repositories the selector lists. */
  repos: RepoEntry[];
  now: Date;
}

/** Every page: the sidebar grouped by scope beside the content, headed by where the page sits. */
export function layout(options: LayoutOptions): string {
  const { title, actions, refresh, token } = options;
  return `<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<title>${html`${title} · tolva`.html}</title>
<link rel="icon" href="/assets/mark.svg" type="image/svg+xml">
${token === undefined ? '' : html`<meta name="tolva-token" content="${token}" />`.html}
<link rel="stylesheet" href="/assets/app.css">
<script src="/assets/app.js"></script>
</head>
<body data-actions="${actions}"${refresh ? ` data-refresh="${refresh}"` : ''}>
<a class="skip" href="#main">Skip to content</a>
<input type="checkbox" id="nav-toggle" class="nav-toggle" aria-label="Show or hide the menu" aria-controls="sidebar">
<div class="shell">
${sidebar(options).html}
<label class="scrim" for="nav-toggle" aria-hidden="true"></label>
<div class="content">
${bar(options).html}
<main id="main" tabindex="-1">
${pageHead(options).html}
<div class="page-body">${options.body.html}</div>
</main>
<footer>Served by <code>tolva operate:serve</code> from this machine's run log, clones, and config. Answers post as you, the same as <code>tolva decide</code>.</footer>
</div>
</div>
</body>
</html>
`;
}

function bar({ scope, repo, title }: LayoutOptions): Html {
  const where = scope === 'repository' && repo && repo !== title ? html`<span>${repo}</span>` : '';
  return html`<header class="bar">
    <label class="nav-button" for="nav-toggle" title="Menu"
      ><span></span><span></span><span></span><span class="sr-only">Menu</span></label
    >
    ${brand(repo)}
    <p class="crumbs">
      <span>${groupOf(scope).label}</span>${where}<span class="here">${title}</span>
    </p>
  </header>`;
}

function pageHead({ scope, repo, title, lede }: LayoutOptions): Html {
  const kicker = repo && title !== repo ? repo : title === repo ? 'Repository' : 'All repositories';
  return html`<header class="page-head">
    ${scope === 'repository' ? html`<p class="kicker">${kicker}</p>` : ''}
    <h1>${title}</h1>
    ${lede ? html`<p class="lede">${lede}</p>` : ''}
  </header>`;
}
