import type { ChangeCursor, RepoChanges } from '@tolva/forge';
import { baseChanges, commentChanges, type BaseState, type CommentsState } from './change-repo.ts';
import { checkChanges, pullChanges, type PullsState } from './change-pulls.ts';
import type { Conditional } from './conditional.ts';

/** Everything the feed remembers between looks, serialized into the cursor it hands out. */
interface FeedState {
  pulls: PullsState;
  comments: CommentsState;
  base: BaseState;
}

/**
 * What changed since the cursor, with ETags so unchanged reads cost nothing: the open pull list
 * by `updated_at`, the gates on their heads, comments since the last look, and the default branch.
 * Without a cursor it only takes a baseline.
 */
export async function changesSince(
  read: Conditional,
  cursor: ChangeCursor | undefined,
  now: () => Date = () => new Date(),
): Promise<RepoChanges> {
  const state = parseCursor(cursor);
  const pulls = await pullChanges(read, state?.pulls);
  const checks = await checkChanges(read, pulls.seen, state?.pulls.heads);
  const comments = await commentChanges(read, state?.comments ?? { since: now().toISOString() });
  const base = await baseChanges(read, state?.base);
  const next: FeedState = {
    pulls: { etag: pulls.etag, seen: pulls.seen, heads: checks.heads },
    comments: comments.state,
    base: base.state,
  };
  const triggers = state
    ? [...pulls.triggers, ...checks.triggers, ...comments.triggers, ...base.triggers]
    : [];
  return { cursor: JSON.stringify(next), triggers };
}

function parseCursor(cursor: ChangeCursor | undefined): FeedState | undefined {
  if (cursor === undefined) return undefined;
  try {
    return JSON.parse(cursor) as FeedState;
  } catch {
    return undefined;
  }
}
