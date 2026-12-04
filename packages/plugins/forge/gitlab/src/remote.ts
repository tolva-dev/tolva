import type { RepoRef } from '@tolva/forge';

/** A GitLab project, with the address of the instance its remote points at. */
export interface GitLabRepo extends RepoRef {
  /** The instance's web address, such as `https://gitlab.com`. */
  baseUrl: string;
}

const patterns: { pattern: RegExp; scheme?: number }[] = [
  { pattern: /^[\w.-]+@([^:/]+):(?!\/)(.+?)(?:\.git)?\/?$/ },
  { pattern: /^ssh:\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\/(.+?)(?:\.git)?\/?$/ },
  { pattern: /^(https?):\/\/(?:[^@/]+@)?([^/]+)\/(.+?)(?:\.git)?\/?$/, scheme: 1 },
];

/**
 * Hosts the forge recognizes: gitlab.com, any host whose first label is `gitlab` (such as
 * `gitlab.example.com`), and the hosts `GITLAB_HOST` names, comma-separated.
 */
export function knownHosts(env: Record<string, string | undefined>): string[] {
  const named = (env.GITLAB_HOST ?? '').split(',').map(hostOf).filter(Boolean);
  return ['gitlab.com', ...named];
}

/** The project a GitLab remote URL names, over SSH or HTTP(S), in nested groups too. */
export function parseRemote(url: string, hosts: readonly string[]): GitLabRepo | undefined {
  const found = patterns
    .map(({ pattern, scheme }) => ({ match: pattern.exec(url.trim()), scheme }))
    .find(({ match }) => match);
  if (!found?.match) return undefined;
  const parts = found.scheme ? found.match.slice(1) : ['https', ...found.match.slice(1)];
  const [scheme = 'https', host = '', path = ''] = parts;
  if (!recognized(host, hosts)) return undefined;
  const segments = path.split('/').filter(Boolean);
  if (segments.length < 2) return undefined;
  const name = segments.at(-1) ?? '';
  return { owner: segments.slice(0, -1).join('/'), name, baseUrl: `${scheme}://${host}` };
}

/** Where the instance of a matched repository lives; gitlab.com for a repository from elsewhere. */
export function baseUrlOf(repo: RepoRef): string {
  return (repo as Partial<GitLabRepo>).baseUrl ?? 'https://gitlab.com';
}

function recognized(host: string, hosts: readonly string[]): boolean {
  const name = host.toLowerCase().replace(/:\d+$/, '');
  return hosts.includes(name) || hosts.includes(host.toLowerCase()) || name.startsWith('gitlab.');
}

function hostOf(entry: string): string {
  const trimmed = entry.trim().toLowerCase();
  if (!trimmed) return '';
  return trimmed.includes('://') ? new URL(trimmed).host : trimmed.replace(/\/.*$/, '');
}
