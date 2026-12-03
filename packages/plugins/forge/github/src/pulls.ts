import type { ClosedPullRequest, Mergeability, PullRequestDetails } from '@tolva/forge';

export interface PullResponse {
  number: number;
  html_url: string;
  title: string;
  body: string | null;
  user: { login: string };
  head: { sha: string; ref: string; repo: { full_name: string } | null };
  base: { ref: string; sha?: string };
  draft: boolean;
  labels: { name: string }[];
  mergeable: boolean | null;
  mergeable_state: string;
  state?: 'open' | 'closed';
  merged_at?: string | null;
  closed_at?: string | null;
  created_at?: string;
  merge_commit_sha?: string | null;
}

/** GitHub's `mergeable_state`, normalized; a mergeability not computed yet is unknown. */
export function mergeabilityOf(
  pull: Pick<PullResponse, 'mergeable' | 'mergeable_state'>,
): Mergeability {
  if (pull.mergeable === null) return 'unknown';
  return mergeStates[pull.mergeable_state] ?? 'blocked';
}

const mergeStates: Record<string, Mergeability> = {
  clean: 'clean',
  unstable: 'clean',
  has_hooks: 'clean',
  behind: 'behind',
  dirty: 'conflict',
  blocked: 'blocked',
};

export function toDetails(pull: PullResponse): PullRequestDetails {
  return {
    number: pull.number,
    url: pull.html_url,
    title: pull.title,
    body: pull.body ?? '',
    author: pull.user.login,
    headSha: pull.head.sha,
    headRef: pull.head.ref,
    headRepo: pull.head.repo?.full_name ?? '',
    baseRef: pull.base.ref,
    baseSha: pull.base.sha ?? '',
    draft: pull.draft,
    labels: pull.labels.map((label) => label.name),
    mergeability: mergeabilityOf(pull),
    state: stateOf(pull),
    ...(pull.created_at && { createdAt: pull.created_at }),
  };
}

/** A closed pull request, with the pull request it reverts when GitHub's Revert button made it. */
export function closedOf(pull: PullResponse): ClosedPullRequest {
  const merged = Boolean(pull.merged_at);
  const reverts = revertedPull(pull);
  return {
    number: pull.number,
    headRef: pull.head.ref,
    ...headRepoOf(pull),
    title: pull.title,
    body: pull.body ?? '',
    merged,
    closedAt: pull.closed_at ?? '',
    author: pull.user.login,
    ...(merged && pull.merge_commit_sha && { mergeCommit: pull.merge_commit_sha }),
    ...(reverts !== undefined && { reverts }),
  };
}

/** The repository a list entry's head branch lives in; none when its fork is gone. */
export function headRepoOf(pull: Pick<PullResponse, 'head'>): { headRepo?: string } {
  return pull.head.repo ? { headRepo: pull.head.repo.full_name } : {};
}

/** GitHub names a revert's branch `revert-<n>-<branch>` and opens its body with `Reverts o/r#<n>`. */
function revertedPull(pull: Pick<PullResponse, 'head' | 'body'>): number | undefined {
  const match =
    /^revert-(\d+)-/.exec(pull.head.ref) ??
    /^Reverts [\w.-]+\/[\w.-]+#(\d+)/m.exec(pull.body ?? '');
  return match ? Number(match[1]) : undefined;
}

function stateOf(pull: Pick<PullResponse, 'state' | 'merged_at'>): 'open' | 'closed' | 'merged' {
  if (pull.merged_at) return 'merged';
  return pull.state === 'closed' ? 'closed' : 'open';
}
