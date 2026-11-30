import type { RepoRef } from '@tolva/plugin';

export function slugOf(repo: RepoRef): string {
  return `${repo.owner}/${repo.name}`;
}
