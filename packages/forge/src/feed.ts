import type { ChangeCursor, ChangeTrigger } from '@tolva/plugin';
import type { Conditional } from './http.ts';

/** Where a feed's look at comments ended: the latest time it saw, and the ETag of that read. */
export interface CommentsState {
  since: string;
  etag?: string | undefined;
}

/** The default branch's head at a feed's last look. */
export interface BaseState {
  branch: string;
  sha: string;
  etag?: string | undefined;
}

/** How a forge names its default branch and its head. */
export interface BranchReads {
  defaultBranch(read: Conditional): Promise<string>;
  path(branch: string): string;
  sha(body: unknown): string;
}

/** The default branch's head, and a trigger when it moved since last time. */
export async function baseChanges(
  read: Conditional,
  state: BaseState | undefined,
  reads: BranchReads,
): Promise<{ state: BaseState; triggers: ChangeTrigger[] }> {
  const branch = state?.branch ?? (await reads.defaultBranch(read));
  const response = await read<unknown>(reads.path(branch), state?.etag);
  if (!response.changed) return { state: state ?? { branch, sha: '' }, triggers: [] };
  const sha = reads.sha(response.body);
  const moved = state !== undefined && state.sha !== sha;
  return {
    state: { branch, sha, etag: response.etag },
    triggers: moved ? [{ kind: 'base-moved', sha }] : [],
  };
}

/** The state a feed serialized into its cursor; nothing when it is missing or not the feed's. */
export function parseCursor<T>(
  cursor: ChangeCursor | undefined,
  isState: (value: Partial<T>) => boolean,
): T | undefined {
  if (cursor === undefined) return undefined;
  try {
    const parsed = JSON.parse(cursor) as Partial<T>;
    return isState(parsed) ? (parsed as T) : undefined;
  } catch {
    return undefined;
  }
}

/** The later of two ISO times. */
export function laterOf(a: string, b: string): string {
  return a > b ? a : b;
}

/** A comment a feed saw: on which issue or pull request, when, and what it says. */
export interface SeenComment {
  number: number;
  body: string;
  at: string;
}

/**
 * The comments written after `since` as triggers, and the state to look from next: the latest time
 * seen, keeping the ETag only while that time stays the same, since it names the same read.
 */
export function commentTriggers(
  state: CommentsState,
  seen: SeenComment[],
  etag: string | undefined,
) {
  const fresh = seen.filter((comment) => comment.at > state.since);
  const since = fresh.map((comment) => comment.at).reduce(laterOf, state.since);
  const triggers = fresh.map(({ number, body, at }): ChangeTrigger => ({
    kind: 'comment',
    number,
    body,
    at,
  }));
  return { state: { since, etag: since === state.since ? etag : undefined }, triggers };
}
