import type { ClosedPull, OutcomeDraft } from './outcomes.ts';

/** A commit on the default branch: its SHA, commit time, and full message. */
export interface BranchCommit {
  sha: string;
  at: string;
  message: string;
}

/**
 * The merged pull requests reverted later: by a commit whose message carries git's
 * `This reverts commit <sha>` line naming the merge commit, or by a merged pull request the forge
 * recognizes as its revert.
 */
export function revertsOf(
  pulls: readonly ClosedPull[],
  commits: readonly BranchCommit[],
): OutcomeDraft[] {
  const merged = pulls.filter((pull) => pull.merged);
  return [...byCommit(merged, commits), ...byPull(merged)];
}

/** The SHAs, seven characters or more, a commit message says it reverts. */
export function revertedShas(message: string): string[] {
  return [...message.matchAll(/This reverts commit ([0-9a-f]{7,40})\b/g)].map(
    (match) => match[1] ?? '',
  );
}

function byCommit(merged: readonly ClosedPull[], commits: readonly BranchCommit[]) {
  return commits.flatMap((commit) =>
    revertedShas(commit.message).flatMap((sha) =>
      merged
        .filter((pull) => pull.mergeCommit?.startsWith(sha))
        .map((pull) => reverted(pull, commit.at, { commit: commit.sha })),
    ),
  );
}

function byPull(merged: readonly ClosedPull[]) {
  return merged.flatMap((revert) =>
    merged
      .filter((pull) => pull.number === revert.reverts)
      .map((pull) => reverted(pull, revert.closedAt, { pull: revert.number })),
  );
}

function reverted(
  pull: ClosedPull,
  at: string,
  by: { commit?: string; pull?: number },
): OutcomeDraft {
  const { number, origin, rule, mergeCommit } = pull;
  const payload = {
    outcome: 'reverted' as const,
    origin,
    ...(rule !== undefined && { rule }),
    at,
    ...(mergeCommit !== undefined && { commit: mergeCommit }),
    by,
  };
  return { pull: number, payload };
}
