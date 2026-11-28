export interface RepoRef {
  owner: string;
  name: string;
}

const patterns = [
  /^git@github\.com:([^/]+)\/(.+?)(?:\.git)?$/,
  /^ssh:\/\/git@github\.com\/([^/]+)\/(.+?)(?:\.git)?$/,
  /^https:\/\/(?:[^@/]+@)?github\.com\/([^/]+)\/(.+?)(?:\.git)?\/?$/,
];

export function parseRemote(url: string): RepoRef | undefined {
  const match = patterns.map((pattern) => pattern.exec(url.trim())).find(Boolean);
  return match?.[1] && match[2] ? { owner: match[1], name: match[2] } : undefined;
}

export function slugOf(repo: RepoRef): string {
  return `${repo.owner}/${repo.name}`;
}
