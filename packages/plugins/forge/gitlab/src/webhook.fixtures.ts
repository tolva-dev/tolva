/** GitLab 17 project hook deliveries, trimmed to the fields tolva reads and a few more. */
const project = {
  id: 42,
  name: 'proj',
  web_url: 'https://gitlab.com/group/sub/proj',
  path_with_namespace: 'group/sub/proj',
  default_branch: 'main',
};

const user = { id: 5, name: 'Alice', username: 'alice' };

export const mergeRequestHook = {
  object_kind: 'merge_request',
  event_type: 'merge_request',
  user,
  project,
  object_attributes: {
    id: 9001,
    iid: 7,
    action: 'update',
    state: 'opened',
    oldrev: 'b'.repeat(40),
    source_branch: 'tolva/parser',
    target_branch: 'main',
    last_commit: { id: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678' },
    updated_at: '2026-12-01 10:00:00 UTC',
  },
  changes: {
    updated_at: { previous: '2026-12-01 09:00:00 UTC', current: '2026-12-01 10:00:00 UTC' },
  },
};

export const noteHook = {
  object_kind: 'note',
  event_type: 'note',
  user,
  project_id: 42,
  project,
  object_attributes: {
    id: 1244,
    note: '/tolva accept 9f2c',
    noteable_type: 'MergeRequest',
    created_at: '2026-12-01 10:05:00 UTC',
    noteable_id: 9001,
  },
  merge_request: { id: 9001, iid: 7, state: 'opened' },
};

export const issueNoteHook = {
  ...noteHook,
  object_attributes: { ...noteHook.object_attributes, noteable_type: 'Issue', note: 'Sounds good' },
  merge_request: undefined,
  issue: { id: 8001, iid: 3, state: 'opened' },
};

export const pipelineHook = {
  object_kind: 'pipeline',
  object_attributes: {
    id: 31,
    ref: 'refs/merge-requests/7/head',
    sha: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678',
    status: 'success',
    source: 'merge_request_event',
    finished_at: '2026-12-01 10:10:00 UTC',
  },
  merge_request: { id: 9001, iid: 7, state: 'opened' },
  user,
  project,
};

export const pushHook = {
  object_kind: 'push',
  event_name: 'push',
  before: 'b'.repeat(40),
  after: 'c'.repeat(40),
  ref: 'refs/heads/main',
  user_username: 'alice',
  project_id: 42,
  project,
  commits: [],
  total_commits_count: 1,
};
