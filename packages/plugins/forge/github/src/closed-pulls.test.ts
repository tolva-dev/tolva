import { describe, expect, it } from 'vitest';
import { closedOf, type PullResponse } from './pulls.ts';

const pull = (changes: Partial<PullResponse>): PullResponse => ({
  number: 9,
  html_url: 'u',
  title: 'T',
  body: null,
  user: { login: 'someone' },
  head: { sha: 'abc', ref: 'feature', repo: null },
  base: { ref: 'main' },
  draft: false,
  labels: [],
  mergeable: null,
  mergeable_state: 'unknown',
  state: 'closed',
  closed_at: '2026-11-10T00:00:00Z',
  merge_commit_sha: 'm1',
  ...changes,
});

const branch = (ref: string) => ({ head: { sha: 'a', ref, repo: null } });

describe('closedOf', () => {
  it.each<[string, Partial<PullResponse>, Record<string, unknown>]>([
    ['closed unmerged, without its merge commit', {}, { merged: false, mergeCommit: undefined }],
    ['merged, with its merge commit', { merged_at: 't' }, { merged: true, mergeCommit: 'm1' }],
    ['a revert by its branch', { merged_at: 't', ...branch('revert-12-tolva/x') }, { reverts: 12 }],
    ['a revert by its body', { body: 'Reverts o/r#13\n\nbecause' }, { reverts: 13 }],
    ['no revert', { body: 'Mentions Reverts o/r#13 inline' }, { reverts: undefined }],
    ['no head repository of a deleted fork', {}, { headRepo: undefined }],
    [
      'the head repository',
      { head: { sha: 'a', ref: 'x', repo: { full_name: 'fork/r' } } },
      { headRepo: 'fork/r' },
    ],
  ])('reads %s', (_, changes, expected) => {
    const closed: Record<string, unknown> = { ...closedOf(pull(changes)) };
    expect(closed).toMatchObject({
      number: 9,
      author: 'someone',
      closedAt: '2026-11-10T00:00:00Z',
    });
    expect(Object.fromEntries(Object.keys(expected).map((key) => [key, closed[key]]))).toEqual(
      expected,
    );
  });
});
