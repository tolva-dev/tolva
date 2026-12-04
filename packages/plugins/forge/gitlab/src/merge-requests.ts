import type {
  ClosedPullRequest,
  Mergeability,
  OpenPullRequest,
  PullRequestDetails,
} from '@tolva/forge';

export interface MergeRequestResponse {
  iid: number;
  web_url: string;
  title: string;
  description: string | null;
  author: { username: string } | null;
  sha: string;
  source_branch: string;
  target_branch: string;
  source_project_id: number;
  target_project_id: number;
  draft?: boolean;
  work_in_progress?: boolean;
  labels: string[];
  detailed_merge_status?: string;
  merge_status?: string;
  has_conflicts?: boolean;
  state: 'opened' | 'closed' | 'merged' | 'locked';
  created_at?: string;
  merged_at?: string | null;
  closed_at?: string | null;
  merge_commit_sha?: string | null;
  squash_commit_sha?: string | null;
  diff_refs?: { base_sha: string; head_sha: string; start_sha: string } | null;
}

/** GitLab's `detailed_merge_status`, normalized; one still being computed is unknown. */
export function mergeabilityOf(
  mr: Pick<MergeRequestResponse, 'detailed_merge_status' | 'merge_status' | 'has_conflicts'>,
): Mergeability {
  const detailed = mr.detailed_merge_status;
  if (detailed) return detailedStates[detailed] ?? 'blocked';
  if (mr.has_conflicts) return 'conflict';
  return legacyStates[mr.merge_status ?? ''] ?? 'unknown';
}

const detailedStates: Record<string, Mergeability> = {
  mergeable: 'clean',
  need_rebase: 'behind',
  conflict: 'conflict',
  broken_status: 'conflict',
  checking: 'unknown',
  unchecked: 'unknown',
  preparing: 'unknown',
  approvals_syncing: 'unknown',
};

const legacyStates: Record<string, Mergeability> = {
  can_be_merged: 'clean',
  cannot_be_merged: 'conflict',
};

/** A merge request as a pull request; `headRepo` is the source project's path when known. */
export function toDetails(mr: MergeRequestResponse, headRepo: string): PullRequestDetails {
  return {
    number: mr.iid,
    url: mr.web_url,
    title: mr.title,
    body: mr.description ?? '',
    author: mr.author?.username ?? '',
    headSha: mr.sha,
    headRef: mr.source_branch,
    headRepo,
    baseRef: mr.target_branch,
    baseSha: mr.diff_refs?.start_sha ?? '',
    draft: draftOf(mr),
    labels: mr.labels,
    mergeability: mergeabilityOf(mr),
    state: stateOf(mr),
    ...(mr.created_at && { createdAt: mr.created_at }),
  };
}

export function toOpen(mr: MergeRequestResponse, slug: string): OpenPullRequest {
  return {
    number: mr.iid,
    headSha: mr.sha,
    headRef: mr.source_branch,
    ...(sameProject(mr) && { headRepo: slug }),
    draft: draftOf(mr),
    ...(mr.created_at && { createdAt: mr.created_at }),
  };
}

/** A closed or merged merge request, with the one it reverts when GitLab's Revert made it. */
export function closedOf(mr: MergeRequestResponse, slug: string): ClosedPullRequest {
  const merged = mr.state === 'merged';
  const mergeCommit = mr.merge_commit_sha ?? mr.squash_commit_sha;
  const reverts = /This reverts merge request !(\d+)/.exec(mr.description ?? '')?.[1];
  return {
    number: mr.iid,
    headRef: mr.source_branch,
    ...(sameProject(mr) && { headRepo: slug }),
    title: mr.title,
    body: mr.description ?? '',
    merged,
    closedAt: (merged ? mr.merged_at : mr.closed_at) ?? '',
    author: mr.author?.username ?? '',
    ...(merged && mergeCommit && { mergeCommit }),
    ...(reverts !== undefined && { reverts: Number(reverts) }),
  };
}

export function sameProject(
  mr: Pick<MergeRequestResponse, 'source_project_id' | 'target_project_id'>,
) {
  return mr.source_project_id === mr.target_project_id;
}

function draftOf(mr: Pick<MergeRequestResponse, 'draft' | 'work_in_progress'>): boolean {
  return Boolean(mr.draft ?? mr.work_in_progress);
}

function stateOf(mr: Pick<MergeRequestResponse, 'state'>): 'open' | 'closed' | 'merged' {
  if (mr.state === 'merged') return 'merged';
  return mr.state === 'opened' ? 'open' : 'closed';
}
