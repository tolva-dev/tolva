import { fromRepository, type HeadRepository, type RepoRef } from '@tolva/forge';

/** The branch a release candidate is proposed from; one candidate at a time. */
export const releaseBranch = 'tolva/release/next';

/**
 * Whether a pull request comes from tolva's release branch in the repository itself, the only one
 * whose marker counts: a fork's `tolva/release/next` is a person's pull request.
 */
export function isReleaseBranch(
  pull: { headRef: string } & HeadRepository,
  repo: RepoRef | string,
): boolean {
  return pull.headRef === releaseBranch && fromRepository(pull, repo);
}
