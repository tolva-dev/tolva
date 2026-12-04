import {
  baseChanges as branchChanges,
  commentTriggers,
  type BaseState,
  type CommentsState,
} from '@tolva/forge';
import type { Conditional } from '@tolva/forge';

interface NoteEvent {
  created_at: string;
  note?: { body: string; noteable_iid: number | null };
}

/** Notes written since last time on any issue or merge request, from the project's events. */
export async function commentChanges(read: Conditional, state: CommentsState) {
  const path = `/events?action=commented&after=${dayBefore(state.since)}&sort=asc&per_page=100`;
  const response = await read<NoteEvent[]>(path, state.etag);
  if (!response.changed) return { state, triggers: [] };
  const seen = response.body.flatMap(({ created_at: at, note }) =>
    note?.noteable_iid ? [{ number: note.noteable_iid, body: note.body, at }] : [],
  );
  return commentTriggers(state, seen, response.etag);
}

/** The default branch's head through the repository's branches API. */
export function baseChanges(read: Conditional, state: BaseState | undefined) {
  return branchChanges(read, state, {
    defaultBranch: async (reader) => {
      const project = await reader<{ default_branch: string }>('', undefined);
      if (!project.changed) throw new Error('GitLab returned no project');
      return project.body.default_branch;
    },
    path: (branch) => `/repository/branches/${encodeURIComponent(branch)}`,
    sha: (body) => (body as { commit: { id: string } }).commit.id,
  });
}

/** GitLab's `after` takes a date and is exclusive, so the day before keeps the whole of `since`. */
function dayBefore(since: string): string {
  return new Date(Date.parse(since) - 86_400_000).toISOString().slice(0, 10);
}
