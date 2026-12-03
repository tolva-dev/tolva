import type { ClosedPullRequest, ForgeView, OpenPullRequest, RepoRef } from '@tolva/plugin';
import { slugOf } from './repo.ts';

/** A pull request as far as where its head branch lives. */
export interface HeadRepository {
  headRepo?: string | undefined;
}

/**
 * Whether a pull request's head branch lives in the repository itself, not in a fork: tolva pushes
 * its branches only there, so a `tolva/` branch name says something only on such a pull request.
 * One whose head repository is unknown (a deleted fork, a forge that does not say) counts as a fork.
 */
export function fromRepository(pull: HeadRepository, repo: RepoRef | string): boolean {
  const slug = typeof repo === 'string' ? repo : slugOf(repo);
  return Boolean(pull.headRepo) && pull.headRepo?.toLowerCase() === slug.toLowerCase();
}

/** Pure: the pull requests whose head branch lives in the repository itself. */
export function repositoryBranches<T extends HeadRepository>(
  pulls: readonly T[],
  repo: RepoRef | string,
): T[] {
  return pulls.filter((pull) => fromRepository(pull, repo));
}

/** The open and recently closed pull requests from the repository's own branches; forks' left out. */
export async function repositoryPulls(
  forge: Pick<ForgeView, 'repo' | 'openPullRequests' | 'closedPullRequests'>,
): Promise<{ open: OpenPullRequest[]; closed: ClosedPullRequest[] }> {
  const [open, closed] = await Promise.all([forge.openPullRequests(), forge.closedPullRequests()]);
  return {
    open: repositoryBranches(open, forge.repo),
    closed: repositoryBranches(closed, forge.repo),
  };
}
