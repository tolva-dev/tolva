import {
  baseChanges as branchChanges,
  commentTriggers,
  type BaseState,
  type CommentsState,
} from '@tolva/forge';
import type { Conditional } from './conditional.ts';

export type { BaseState, CommentsState } from '@tolva/forge';

interface CommentListing {
  issue_url: string;
  body: string | null;
  updated_at: string;
}

/** Comments written or edited since last time, on any issue or pull request of the repository. */
export async function commentChanges(read: Conditional, state: CommentsState) {
  const path = `/issues/comments?since=${encodeURIComponent(state.since)}&sort=updated&direction=asc&per_page=100`;
  const response = await read<CommentListing[]>(path, state.etag);
  if (!response.changed) return { state, triggers: [] };
  const seen = response.body.map((comment) => ({
    number: Number(comment.issue_url.split('/').at(-1)),
    body: comment.body ?? '',
    at: comment.updated_at,
  }));
  return commentTriggers(state, seen, response.etag);
}

/** The default branch's head, and a trigger when it moved since last time. */
export function baseChanges(read: Conditional, state: BaseState | undefined) {
  return branchChanges(read, state, {
    defaultBranch,
    path: (branch) => `/branches/${encodeURIComponent(branch)}`,
    sha: (body) => (body as { commit: { sha: string } }).commit.sha,
  });
}

async function defaultBranch(read: Conditional): Promise<string> {
  const response = await read<{ default_branch: string }>('', undefined);
  if (!response.changed) throw new Error('GitHub returned no repository');
  return response.body.default_branch;
}
