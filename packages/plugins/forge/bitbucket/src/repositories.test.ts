import { describe, expect, it } from 'vitest';
import { api, page, pullRequest, recordedFetch, repo, type Recorded } from './api.fixtures.ts';
import { bitbucketForge } from './bitbucket.ts';
import { filesOf } from './repositories.ts';

const open = (responses: Record<string, Recorded>) => {
  const fetch = recordedFetch(responses);
  return { fetch, forge: bitbucketForge({ repo, token: 't', fetch, quotas: new Map() }) };
};
const other = 'https://api.bitbucket.org/2.0/repositories/lib/core';

const diff = [
  'diff --git a/src/a.ts b/src/a.ts',
  'index 1..2 100644',
  '--- a/src/a.ts',
  '+++ b/src/a.ts',
  '@@ -1 +1 @@',
  '-old',
  '+new',
  'diff --git a/gone.ts b/gone.ts',
  'deleted file mode 100644',
  '--- a/gone.ts',
  '+++ /dev/null',
  '@@ -1 +0,0 @@',
  '-x',
  '',
].join('\n');

describe('repositories', () => {
  it('splits a unified diff per file', () => {
    expect(filesOf(diff)).toEqual([
      { filename: 'src/a.ts', patch: '@@ -1 +1 @@\n-old\n+new' },
      { filename: 'gone.ts', patch: '@@ -1 +0,0 @@\n-x' },
    ]);
    expect(filesOf('')).toEqual([]);
  });

  it('compares, resolves, and finds the latest tag of another repository', async () => {
    const { forge } = open({
      [`GET ${other}/diff/v2..v1`]: { body: diff },
      [`GET ${other}/commit/v2`]: { body: { hash: 'd'.repeat(40) } },
      [`GET ${other}/refs/tags?sort=-target.date&pagelen=1`]: { body: page([{ name: 'v2' }]) },
    });
    expect((await forge.compare('lib/core', 'v1', 'v2')).map((file) => file.filename)).toEqual([
      'src/a.ts',
      'gone.ts',
    ]);
    expect(await forge.resolveRef('lib/core', 'v2')).toBe('d'.repeat(40));
    expect(await forge.resolveRef('lib/core', 'nope')).toBeUndefined();
    expect(await forge.latestRelease('lib/core')).toBe('v2');
  });

  it('tags a release with its notes, keeping a tag that exists', async () => {
    const release = { tag: 'v1.0.0', sha: 'd'.repeat(40), title: 'v1.0.0', body: 'Notes' };
    const { fetch, forge } = open({ [`POST ${api}/refs/tags`]: { status: 201, body: {} } });
    expect(await forge.createRelease?.(release)).toBe('https://bitbucket.org/team/app/src/v1.0.0');
    expect(JSON.parse(String(fetch.mock.calls.at(-1)?.[1].body))).toEqual({
      name: 'v1.0.0',
      target: { hash: 'd'.repeat(40) },
      message: 'v1.0.0\n\nNotes',
    });
    const kept = open({ [`GET ${api}/refs/tags/v1.0.0`]: { body: { name: 'v1.0.0' } } });
    await kept.forge.createRelease?.(release);
    expect(kept.fetch.mock.calls.map(([, init]) => init.method)).toEqual(['GET']);
  });

  it('lists closed pull requests with full merge commits and the one a revert names', async () => {
    const merged = {
      ...pullRequest,
      state: 'MERGED',
      merge_commit: { hash: 'e'.repeat(12) },
      updated_on: '2026-12-02T10:00:00+00:00',
    };
    const revert = {
      ...pullRequest,
      id: 9,
      state: 'DECLINED',
      title: 'Revert "Add parser" (pull request #7)',
      source: { ...pullRequest.source, repository: { full_name: 'alice/app' } },
    };
    const { forge } = open({
      [`GET ${api}/pullrequests?state=MERGED&state=DECLINED&sort=-updated_on&pagelen=50`]: {
        body: page([merged, revert]),
      },
      [`GET ${api}/commit/${'e'.repeat(12)}?fields=hash`]: { body: { hash: 'e'.repeat(40) } },
    });
    expect(await forge.closedPullRequests()).toEqual([
      {
        number: 7,
        headRef: 'tolva/parser',
        headRepo: 'team/app',
        title: 'Add parser',
        body: 'Closes #3',
        merged: true,
        closedAt: '2026-12-02T10:00:00.000Z',
        author: 'alice',
        mergeCommit: 'e'.repeat(40),
      },
      {
        number: 9,
        headRef: 'tolva/parser',
        title: revert.title,
        body: 'Closes #3',
        merged: false,
        closedAt: '2026-12-01T10:00:00.654Z',
        author: 'alice',
        reverts: 7,
      },
    ]);
  });

  it('reads changed files from the diffstat and the commit date', async () => {
    const { forge } = open({
      [`GET ${api}/pullrequests/7/diffstat?pagelen=100`]: {
        body: page([
          { status: 'modified', new: { path: 'a.ts' }, old: { path: 'a.ts' } },
          { status: 'removed', new: null, old: { path: 'b.ts' } },
        ]),
      },
      [`GET ${api}/commit/abc`]: { body: { hash: 'abc', date: '2026-12-01T10:00:00+00:00' } },
    });
    expect(await forge.changedFiles(7)).toEqual(['a.ts', 'b.ts']);
    expect(await forge.commitDate('abc')).toBe('2026-12-01T10:00:00.000Z');
  });
});
