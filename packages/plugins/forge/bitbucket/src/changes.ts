import {
  parseCursor,
  type BaseState,
  type ChangeCursor,
  type CommentsState,
  type Conditional,
  type RepoChanges,
} from '@tolva/forge';
import { pullChanges, type PullsState } from './change-pulls.ts';
import { baseChanges, commentChanges } from './change-repo.ts';

/** What the feed keeps between looks, serialized into its cursor. */
type Looked = { pulls: PullsState; comments: CommentsState; base: BaseState };

/**
 * Open pull requests by `updated_on` and the statuses on their heads, comments since the last
 * look, and the default branch, each read with its ETag where Bitbucket sends one. The first
 * look, without a cursor, is a baseline that names nothing.
 */
export function changeFeed(read: Conditional, clock = () => new Date()) {
  return async (cursor: ChangeCursor | undefined): Promise<RepoChanges> => {
    const last = parseCursor<Looked>(cursor, (parsed) => parsed.pulls?.open !== undefined);
    const pulls = await pullChanges(read, last?.pulls);
    const comments = await commentChanges(read, last?.comments ?? { since: clock().toISOString() });
    const base = await baseChanges(read, last?.base);
    const looked: Looked = { pulls: pulls.state, comments: comments.state, base: base.state };
    const triggers = last ? [pulls, comments, base].flatMap(({ triggers: each }) => each) : [];
    return { cursor: JSON.stringify(looked), triggers };
  };
}
