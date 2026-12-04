import { describe, expect, it } from 'vitest';
import { mergeRequest } from './api.fixtures.ts';
import {
  closedOf,
  mergeabilityOf,
  toDetails,
  toOpen,
  type MergeRequestResponse,
} from './merge-requests.ts';

const mr = mergeRequest as MergeRequestResponse;

describe('mergeabilityOf', () => {
  it.each([
    [{ detailed_merge_status: 'mergeable' }, 'clean'],
    [{ detailed_merge_status: 'need_rebase' }, 'behind'],
    [{ detailed_merge_status: 'conflict' }, 'conflict'],
    [{ detailed_merge_status: 'checking' }, 'unknown'],
    [{ detailed_merge_status: 'ci_must_pass' }, 'blocked'],
    [{ detailed_merge_status: 'not_approved' }, 'blocked'],
    [{ merge_status: 'can_be_merged' }, 'clean'],
    [{ merge_status: 'unchecked', has_conflicts: true }, 'conflict'],
    [{ merge_status: 'unchecked' }, 'unknown'],
  ])('maps %o to %s', (state, expected) => {
    expect(mergeabilityOf(state)).toBe(expected);
  });
});

describe('merge requests as pull requests', () => {
  it('reads the details', () => {
    expect(toDetails(mr, 'group/sub/proj')).toEqual({
      number: 7,
      url: mr.web_url,
      title: 'Add parser',
      body: 'Closes #3',
      author: 'alice',
      headSha: mr.sha,
      headRef: 'tolva/parser',
      headRepo: 'group/sub/proj',
      baseRef: 'main',
      baseSha: 'c'.repeat(40),
      draft: false,
      labels: ['tolva:verified'],
      mergeability: 'clean',
      state: 'open',
      createdAt: mr.created_at,
    });
  });

  it('leaves the head repository of a fork unknown in listings', () => {
    expect(toOpen(mr, 'group/sub/proj').headRepo).toBe('group/sub/proj');
    expect(toOpen({ ...mr, source_project_id: 99 }, 'group/sub/proj').headRepo).toBeUndefined();
  });

  it('reads a merged revert and a closed merge request', () => {
    const merged = {
      ...mr,
      state: 'merged' as const,
      merged_at: '2026-12-02T00:00:00Z',
      merge_commit_sha: 'd'.repeat(40),
      description: 'Revert "Add parser"\n\nThis reverts merge request !5',
    };
    expect(closedOf(merged, 'group/sub/proj')).toMatchObject({
      merged: true,
      closedAt: '2026-12-02T00:00:00Z',
      mergeCommit: 'd'.repeat(40),
      reverts: 5,
    });
    const closed = closedOf({ ...mr, state: 'closed', closed_at: '2026-12-03T00:00:00Z' }, 'x/y');
    expect(closed).toMatchObject({ merged: false, closedAt: '2026-12-03T00:00:00Z' });
    expect(closed.mergeCommit).toBeUndefined();
  });
});
