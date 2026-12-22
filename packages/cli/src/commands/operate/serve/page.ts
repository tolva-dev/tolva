import { forgeSites } from './forge-sites.ts';
import { noLinks, type ForgeLinks } from './ui/forge-links.ts';
import { layout } from './ui/layout.ts';
import { scopeOf } from './ui/nav.ts';
import { notice } from './ui/parts.ts';
import type { Reader } from './ui/read.ts';
import { readCatalog } from './ui/repo-catalog.ts';
import { decisionsView } from './ui/view-decisions.ts';
import { graphView } from './ui/view-graph.ts';
import { indicatorsView } from './ui/view-indicators.ts';
import { logView } from './ui/view-log.ts';
import { overviewView } from './ui/view-overview.ts';
import { pullView } from './ui/view-pull.ts';
import { queueView } from './ui/view-queue.ts';
import { usageView } from './ui/view-usage.ts';
import { jobsView } from './ui/view-jobs.ts';
import { pullsView } from './ui/view-pulls.ts';
import { tradeoffView } from './ui/view-tradeoff.ts';
import { settingsViews } from './ui/view-settings.ts';
import { repoOf, type View } from './ui/view.ts';

/** The pages of the web UI; the sidebar groups them by scope (ui/nav.ts). */
const views: View[] = [
  overviewView,
  queueView,
  usageView,
  pullsView,
  logView,
  jobsView,
  decisionsView,
  indicatorsView,
  tradeoffView,
  graphView,
  pullView,
  ...settingsViews,
];

export interface PageOptions {
  ctx: Reader;
  url: URL;
  actions: boolean;
  /** The action token, carried only by the page a loopback server serves. */
  token?: string | undefined;
  /** Whether the request came from this server's own pages (or a tool), not another site. */
  fromHere: boolean;
}

/** The page at `url`, rendered on the server from the same envelopes the API serves. */
export async function page({
  ctx,
  url,
  actions,
  token,
  fromHere,
}: PageOptions): Promise<string | undefined> {
  const view = views.find((each) => each.path === url.pathname);
  if (!view) return undefined;
  const repo = repoOf(url.searchParams);
  const named = url.searchParams.get('repo')?.trim();
  const catalog = readCatalog(ctx);
  const forge = catalog.then((entries) => linksOf(ctx, [...entries.map((e) => e.repo), repo]));
  const [body, repos] = await Promise.all([
    named && !repo
      ? { title: view.label, body: notice(`Not a repository: ${named}; use owner/name.`) }
      : view.render({ ctx, query: url.searchParams, repo, actions, fromHere, forge }),
    catalog,
  ]);
  const scope = scopeOf(view.path, repo, view.scope ?? 'repository');
  return layout({ ...body, path: view.path, scope, repo, actions, token, repos, now: new Date() });
}

/** The forge links of the repositories a page may show; none when the remotes cannot be read. */
function linksOf(ctx: Reader, repos: (string | undefined)[]): Promise<ForgeLinks> {
  const named = repos.filter((repo): repo is string => repo !== undefined);
  return forgeSites(ctx, named).catch(() => noLinks);
}
