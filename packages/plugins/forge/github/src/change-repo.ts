import type { ChangeTrigger } from '@tolva/forge';
import type { Conditional } from './conditional.ts';

export interface CommentsState {
  since: string;
  etag?: string | undefined;
}

export interface BaseState {
  branch: string;
  sha: string;
  etag?: string | undefined;
}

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
  const fresh = response.body.filter((comment) => comment.updated_at > state.since);
  const since = fresh.reduce((latest, comment) => maxOf(latest, comment.updated_at), state.since);
  const triggers = fresh.map((comment): ChangeTrigger => ({
    kind: 'comment',
    number: Number(comment.issue_url.split('/').at(-1)),
    body: comment.body ?? '',
    at: comment.updated_at,
  }));
  return { state: { since, etag: since === state.since ? response.etag : undefined }, triggers };
}

/** The default branch's head, and a trigger when it moved since last time. */
export async function baseChanges(read: Conditional, state: BaseState | undefined) {
  const branch = state?.branch ?? (await defaultBranch(read));
  const path = `/branches/${encodeURIComponent(branch)}`;
  const response = await read<{ commit: { sha: string } }>(path, state?.etag);
  if (!response.changed) return { state: state ?? { branch, sha: '' }, triggers: [] };
  const sha = response.body.commit.sha;
  const moved = state !== undefined && state.sha !== sha;
  return {
    state: { branch, sha, etag: response.etag },
    triggers: moved ? [{ kind: 'base-moved', sha } satisfies ChangeTrigger] : [],
  };
}

async function defaultBranch(read: Conditional): Promise<string> {
  const response = await read<{ default_branch: string }>('', undefined);
  if (!response.changed) throw new Error('GitHub returned no repository');
  return response.body.default_branch;
}

function maxOf(a: string, b: string): string {
  return a > b ? a : b;
}
