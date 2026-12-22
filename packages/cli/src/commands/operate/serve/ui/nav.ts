import { href } from './html.ts';

/** What a page is about: every repository, the chosen one, or tolva itself on this machine. */
export type Scope = 'overall' | 'repository' | 'settings';

export interface NavGroup {
  scope: Scope;
  label: string;
  items: { path: string; label: string }[];
}

/** The sidebar, grouped by scope; the overview serves both every repository and the chosen one. */
export const navGroups: NavGroup[] = [
  group('overall', 'Overall', [
    ['/', 'Repositories'],
    ['/queue', 'Queue'],
    ['/usage', 'Usage'],
  ]),
  group('repository', 'Repository', [
    ['/', 'Overview'],
    ['/pulls', 'Pull requests and issues'],
    ['/log', 'Run log'],
    ['/jobs', 'Job analytics'],
    ['/decisions', 'Decisions'],
    ['/indicators', 'Indicators'],
    ['/tradeoff', 'Trade-off'],
    ['/graph', 'Graph'],
    ['/settings/repository', 'Settings'],
  ]),
  group('settings', 'tolva settings', [
    ['/settings', 'Owner config'],
    ['/settings/agents', 'Agents and plans'],
    ['/settings/limits', 'Limits and budgets'],
    ['/settings/storage', 'Storage'],
    ['/settings/daemon', 'Daemon'],
  ]),
];

/** The scope of the page at `path`: the overview is the chosen repository's once one is chosen. */
export function scopeOf(path: string, repo: string | undefined, fallback: Scope): Scope {
  if (path === '/') return repo ? 'repository' : 'overall';
  return navGroups.find((each) => each.items.some((item) => item.path === path))?.scope ?? fallback;
}

/** Repository links carry the chosen repository; the others are about every repository. */
export function navHref(scope: Scope, path: string, repo: string | undefined): string {
  return href(path, { repo: scope === 'repository' ? repo : undefined });
}

export function isCurrent(scope: Scope, item: string, path: string, repo: string | undefined) {
  return item === path && (path !== '/' || (scope === 'repository') === (repo !== undefined));
}

export function groupOf(scope: Scope): NavGroup {
  return navGroups.find((each) => each.scope === scope) ?? (navGroups[0] as NavGroup);
}

function group(scope: Scope, label: string, items: [string, string][]): NavGroup {
  return { scope, label, items: items.map(([path, itemLabel]) => ({ path, label: itemLabel })) };
}
