import type { MergeResult } from '@tolva/forge';
import type { Request } from './client.ts';
import type { MergeRequestResponse } from './merge-requests.ts';

/** Rebases the merge request onto its target, refusing when its head moved from the expected one. */
export async function updateBranch(
  request: Request,
  number: number,
  expectedHead: string,
): Promise<void> {
  const { sha } = await request<MergeRequestResponse>('GET', `/merge_requests/${number}`);
  if (sha !== expectedHead)
    throw new Error(`merge request !${number} is at ${sha}, not the expected ${expectedHead}`);
  await request('PUT', `/merge_requests/${number}/rebase`);
}

/** Merges only at `sha`: GitLab answers 409 when the head moved, which comes back unmerged. */
export async function mergeRequest(
  request: Request,
  number: number,
  sha: string,
  title: string,
): Promise<MergeResult> {
  try {
    const merged = await request<MergeRequestResponse>('PUT', `/merge_requests/${number}/merge`, {
      sha,
      merge_commit_message: title,
    });
    if (merged.state !== 'merged')
      return { merged: false, message: `merge request !${number} is ${merged.state}` };
    const commit = merged.merge_commit_sha ?? merged.squash_commit_sha ?? merged.sha;
    return { merged: true, sha: commit, message: 'merged' };
  } catch (error) {
    return { merged: false, message: error instanceof Error ? error.message : String(error) };
  }
}
