/** A repository on a forge, by its owner and name. */
export interface RepoRef {
  owner: string;
  name: string;
}

export function slugOf(repo: RepoRef): string {
  return `${repo.owner}/${repo.name}`;
}
