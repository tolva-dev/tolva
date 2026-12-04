import type { RepoRef } from '@tolva/forge';

const host = 'bitbucket.org';

const patterns: RegExp[] = [
  /^[\w.-]+@([^:/]+):(?!\/)([^/]+)\/([^/]+?)(?:\.git)?\/?$/,
  /^ssh:\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/,
  /^https?:\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\/([^/]+)\/([^/]+?)(?:\.git)?\/?$/,
];

/** The repository a Bitbucket Cloud remote names: `workspace/repo` on bitbucket.org, over SSH or HTTPS. */
export function parseRemote(url: string): RepoRef | undefined {
  const match = patterns.map((pattern) => pattern.exec(url.trim())).find(Boolean);
  if (!match) return undefined;
  const [, found = '', owner = '', name = ''] = match;
  return found.toLowerCase() === host ? { owner, name } : undefined;
}
