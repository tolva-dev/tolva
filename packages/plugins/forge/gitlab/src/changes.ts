import { parseCursor, type ChangeCursor, type Conditional, type RepoChanges } from '@tolva/forge';
import type { BaseState, CommentsState } from '@tolva/forge';
import { mergeChanges, statusChanges, type MergesState } from './change-merges.ts';
import { baseChanges, commentChanges } from './change-repo.ts';

interface Cursor {
  merges: MergesState;
  comments: CommentsState;
  base: BaseState;
}

/**
 * Open merge requests by `updated_at`, the statuses on their heads, notes since the last look, and
 * the default branch, each read with its ETag. The first look, without a cursor, is a baseline.
 */
export async function changesSince(
  read: Conditional,
  cursor: ChangeCursor | undefined,
  now: () => Date = () => new Date(),
): Promise<RepoChanges> {
  const last = parseCursor<Cursor>(cursor, (parsed) => parsed.merges !== undefined);
  const merges = await mergeChanges(read, last?.merges);
  const statuses = await statusChanges(read, merges.seen, last?.merges.heads);
  const comments = await commentChanges(read, last?.comments ?? { since: now().toISOString() });
  const base = await baseChanges(read, last?.base);
  const looked = [merges, statuses, comments, base];
  const next: Cursor = {
    merges: { etag: merges.etag, seen: merges.seen, heads: statuses.heads },
    comments: comments.state,
    base: base.state,
  };
  return {
    cursor: JSON.stringify(next),
    triggers: last ? looked.flatMap((each) => each.triggers) : [],
  };
}
