import { html, raw, href, type Html } from './html.ts';

export interface LayoutOptions {
  title: string;
  path: string;
  repo: string | undefined;
  body: Html;
  /** The sections the navigation lists. */
  nav: { path: string; label: string }[];
  actions: boolean;
  /** The action token, carried only by the page a loopback server serves. */
  token: string | undefined;
  /** Seconds between refreshes; none for a page that should hold still. */
  refresh?: number;
  /** Where the repository field leads: the same page, or the overview for a page about one item. */
  repoAction?: string;
}

/** The mark on dark (sodium strokes, ice dot) or light (ink strokes, sodium dot), by theme. */
export const mark = raw(
  '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path class="mark-line" d="M12 16 H52 L37 34 V46 H27 V34 Z" fill="none" stroke-width="4" stroke-linejoin="round"/><path class="mark-line" d="M19 24 H45" stroke-width="3" stroke-linecap="round"/><circle class="mark-dot" cx="32" cy="54" r="3.2"/></svg>',
);

/** Every page: the header with the mark, sections, repository field, and theme switch. */
export function layout(options: LayoutOptions): string {
  const { title, body, actions, token, refresh } = options;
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
${header(options).html}
<main id="main" tabindex="-1">
<h1>${html`${title}`.html}</h1>
${body.html}
</main>
<footer>Served by <code>tolva operate:serve</code> from this machine's run log and clones. Answers post as you, the same as <code>tolva decide</code>.</footer>
</body>
</html>
`;
}

function header({ path, repo, nav, actions, token, repoAction }: LayoutOptions): Html {
  return html`<header class="top">
    <a class="brand" href="${href('/', { repo })}">${mark}<span class="wordmark">tolva</span></a>
    <nav aria-label="Sections">
      <ul>
        ${nav.map((item) => navItem(item, path, repo))}
      </ul>
    </nav>
    <form class="repo" method="get" action="${repoAction ?? path}" role="search">
      <label for="repo">Repository</label>
      <input
        id="repo"
        name="repo"
        value="${repo ?? ''}"
        placeholder="owner/name"
        autocomplete="off"
        size="18"
      />
      <button type="submit">Show</button>
      ${actions && token === undefined ? html`<label for="token">Action token</label><input id="token" type="password" autocomplete="off" size="12" />` : ''}
    </form>
    <button type="button" class="theme" id="theme" aria-pressed="false" hidden>Light theme</button>
  </header>`;
}

function navItem(
  item: { path: string; label: string },
  path: string,
  repo: string | undefined,
): Html {
  const current = item.path === path ? raw(' aria-current="page"') : '';
  return html`<li><a href="${href(item.path, { repo })}" ${current}>${item.label}</a></li>`;
}
