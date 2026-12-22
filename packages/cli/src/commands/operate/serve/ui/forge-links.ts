import type { ForgeSite } from '@tolva/forge';
import { blobUrl, commitUrl, pageUrl } from '@tolva/runtime/report/links.ts';
import { href, html, link, outsideUrl, short, type Html } from './html.ts';

/** Each repository's forge site, keyed by `owner/name`; a repository without one gets no links. */
export type ForgeLinks = ReadonlyMap<string, ForgeSite>;

export const noLinks: ForgeLinks = new Map();

/** One repository and the forge links of every repository, for sections about that repository. */
export interface RepoLinks {
  repo: string;
  links: ForgeLinks;
}

export const unlinked: RepoLinks = { repo: '', links: noLinks };

/** A page on the forge: a pull request or issue, a commit, a file (at a line), or a CI run. */
export type ForgeTarget =
  | { kind: 'pull' | 'issue'; number: number }
  | { kind: 'commit'; sha: string }
  | { kind: 'blob'; ref: string; path: string; line?: number | undefined }
  | { kind: 'run'; id: string | number };

/** The small external link to a target's forge page, opening in a new tab; nothing without one. */
export function onForge(links: ForgeLinks, repo: string, target: ForgeTarget, label: string): Html {
  return forgeAnchor(
    links,
    repo,
    target,
    (name) =>
      html`<span aria-hidden="true">↗</span><span class="sr-only">${label} on ${name}</span>`,
  );
}

/** `Open on GitHub ↗` for a target, as a page's own link to the forge; nothing without one. */
export function openOnForge(links: ForgeLinks, repo: string, target: ForgeTarget): Html {
  return forgeAnchor(
    links,
    repo,
    target,
    (name) => html`Open on ${name} <span aria-hidden="true">↗</span>`,
  );
}

/** A pull request's page here, else an issue's text, each followed by its forge link. */
export function subjectLink(
  links: ForgeLinks,
  repo: string,
  subject: { kind: string; number?: number | undefined },
  text: string,
): Html {
  const { kind, number } = subject;
  if (number === undefined || (kind !== 'pull' && kind !== 'issue')) return html`${text}`;
  const here = kind === 'pull' ? link(href('/pull', { repo, number }), text) : html`${text}`;
  return html`${here}${onForge(links, repo, { kind, number }, `${kind === 'pull' ? 'Pull request' : 'Issue'} #${number}`)}`;
}

/** A commit's short sha, followed by its forge link. */
export function commitLink(links: ForgeLinks, repo: string | undefined, sha: string): Html {
  const label = `Commit ${short(sha)}`;
  return html`<code>${short(sha)}</code
    >${repo ? onForge(links, repo, { kind: 'commit', sha }, label) : ''}`;
}

/** `path:line` as code, followed by its link into the file at `ref` on the forge. */
export function fileLink(
  links: ForgeLinks,
  repo: string | undefined,
  at: { ref: string | undefined; path: string; line?: number | undefined },
): Html {
  const place = at.line ? `${at.path}:${at.line}` : at.path;
  const linked =
    repo && at.ref ? onForge(links, repo, { kind: 'blob', ...at, ref: at.ref }, place) : '';
  return html`<code>${place}</code>${linked}`;
}

function forgeAnchor(
  links: ForgeLinks,
  repo: string,
  target: ForgeTarget,
  content: (name: string) => Html,
): Html {
  const site = links.get(repo);
  const url = site && outsideUrl(urlOf(site, target));
  if (!site || !url) return html``;
  return html` <a
    class="forge"
    href="${url}"
    target="_blank"
    rel="noopener noreferrer"
    title="Open on ${site.name}"
    >${content(site.name)}</a
  >`;
}

function urlOf(site: ForgeSite, target: ForgeTarget): string | undefined {
  if (target.kind === 'commit') return commitUrl(site, target.sha);
  if (target.kind === 'run') return pageUrl(site, 'run', target.id);
  if (target.kind !== 'blob') return pageUrl(site, target.kind, target.number);
  const range = target.line ? ([target.line, target.line] as const) : undefined;
  return blobUrl({ forge: site, head: target.ref }, target.path, range);
}
