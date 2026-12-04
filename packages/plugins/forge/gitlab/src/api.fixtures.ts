import { vi } from 'vitest';
import type { Fetch } from './client.ts';

export const api = 'https://gitlab.com/api/v4/projects/group%2Fsub%2Fproj';
export const repo = { owner: 'group/sub', name: 'proj' };
export const head = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';

/** One recorded answer: a JSON body, or a status with a text body, and its headers. */
export interface Recorded {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
}

/** A fetch answering `METHOD url` from recorded GitLab responses; anything else is a 404. */
export function recordedFetch(responses: Record<string, Recorded>) {
  return vi.fn<Fetch>(async (url, init) => {
    const found = responses[`${init.method ?? 'GET'} ${url}`];
    if (!found) return new Response('{"message":"404 Not Found"}', { status: 404 });
    const { status = 200, body, headers = {} } = found;
    const text = typeof body === 'string' ? body : JSON.stringify(body ?? null);
    return new Response(status === 304 || status === 204 ? null : text, { status, headers });
  });
}

/** A merge request as GitLab 17 answers it, trimmed to the fields tolva reads and a few more. */
export const mergeRequest = {
  id: 9001,
  iid: 7,
  project_id: 42,
  title: 'Add parser',
  description: 'Closes #3',
  state: 'opened',
  created_at: '2026-11-30T09:00:00.000Z',
  updated_at: '2026-12-01T10:00:00.000Z',
  merged_at: null,
  closed_at: null,
  target_branch: 'main',
  source_branch: 'tolva/parser',
  source_project_id: 42,
  target_project_id: 42,
  author: { id: 5, username: 'alice', name: 'Alice' },
  labels: ['tolva:verified'],
  draft: false,
  work_in_progress: false,
  merge_status: 'can_be_merged',
  detailed_merge_status: 'mergeable',
  has_conflicts: false,
  sha: head,
  merge_commit_sha: null,
  squash_commit_sha: null,
  web_url: 'https://gitlab.com/group/sub/proj/-/merge_requests/7',
  diff_refs: { base_sha: 'b'.repeat(40), head_sha: head, start_sha: 'c'.repeat(40) },
};

/** An issue as GitLab 17 answers it, trimmed. */
export const issue = {
  id: 8001,
  iid: 3,
  project_id: 42,
  title: 'Parser idea',
  description: 'Parse things <!-- tolva:idea -->',
  state: 'opened',
  labels: ['tolva:idea'],
  web_url: 'https://gitlab.com/group/sub/proj/-/issues/3',
};
