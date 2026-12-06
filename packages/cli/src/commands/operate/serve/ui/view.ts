import type { ForgeLinks } from './forge-links.ts';
import type { Html } from './html.ts';
import type { Reader } from './read.ts';

/** What a page is rendered from: the commands it may invoke and the request's query. */
export interface PageRequest {
  ctx: Reader;
  query: URLSearchParams;
  /** The chosen repository, when the query names a valid `owner/name`. */
  repo: string | undefined;
  /** Whether answers can be posted from this page. */
  actions: boolean;
  /** Whether the request came from this server's own pages (or a tool), not another site. */
  fromHere: boolean;
  /** Each repository's forge links, built from its remote with no forge call. */
  forge: Promise<ForgeLinks>;
}

interface PageBody {
  title: string;
  body: Html;
  refresh?: number;
  repoAction?: string;
}

/** One section of the UI: where it is served, its name in the navigation, and how it renders. */
export interface View {
  path: string;
  label: string;
  /** Left out of the navigation, such as the page of one pull request. */
  hidden?: boolean;
  render(request: PageRequest): Promise<PageBody>;
}

/** `owner/name`, where a GitLab owner may be a nested group path. */
const slug = /^[\w.-]+(?:\/[\w.-]+)+$/;

/** The repository a query names, when it is a valid `owner/name` (or `group/sub/name`). */
export function repoOf(query: URLSearchParams): string | undefined {
  const repo = query.get('repo')?.trim();
  return repo && slug.test(repo) && !repo.includes('..') ? repo : undefined;
}
