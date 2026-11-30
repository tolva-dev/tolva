import type { Mergeability, PullRequestDetails } from '@tolva/forge';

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

function stateOf(pull: Pick<PullResponse, 'state' | 'merged_at'>): 'open' | 'closed' | 'merged' {
  if (pull.merged_at) return 'merged';
  return pull.state === 'closed' ? 'closed' : 'open';
}
