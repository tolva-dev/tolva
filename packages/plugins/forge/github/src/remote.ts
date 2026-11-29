import type { RepoRef } from '@tolva/forge';

const patterns = [
  /^git@github\.com:([^/]+)\/(.+?)(?:\.git)?$/,
  /^ssh:\/\/git@github\.com\/([^/]+)\/(.+?)(?:\.git)?$/,
  /^https:\/\/(?:[^@/]+@)?github\.com\/([^/]+)\/(.+?)(?:\.git)?\/?$/,
];

/** The repository a github.com remote URL names, over SSH or HTTPS. */
export function parseRemote(url: string): RepoRef | undefined {
  const match = patterns.map((pattern) => pattern.exec(url.trim())).find(Boolean);
  return match?.[1] && match[2] ? { owner: match[1], name: match[2] } : undefined;
}

/** Where the daemon clones a repository from. */
export function cloneUrl(slug: string): string {
  return `https://github.com/${slug}.git`;
}
