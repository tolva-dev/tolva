import { describe, expect, it } from 'vitest';
import { api, mergeRequest, recordedFetch, repo } from './api.fixtures.ts';
import { gitlabForge } from './gitlab.ts';

const instance = 'https://gitlab.com/api/v4';
const other = `${instance}/projects/tools%2Flint`;

describe('people, releases, and other projects', () => {
  it('counts developers and above as writers, directly or through a group', async () => {
    const fetch = recordedFetch({
      [`GET ${instance}/users?username=alice`]: { body: [{ id: 5 }] },
      [`GET ${api}/members/all/5`]: { body: { access_level: 30 } },
      [`GET ${instance}/users?username=rita`]: { body: [{ id: 6 }] },
      [`GET ${api}/members/all/6`]: { body: { access_level: 20 } },
    });
    const forge = gitlabForge({ repo, token: 't', fetch });
    expect(await forge.canWrite('alice')).toBe(true);
    expect(await forge.canWrite('rita')).toBe(false);
    expect(await forge.canWrite('nobody')).toBe(false);
  });

  it('keeps a release a tag already has and creates a missing one', async () => {
    const self = 'https://gitlab.com/group/sub/proj/-/releases/v1.0.0';
    const existing = recordedFetch({
      [`GET ${api}/releases/v1.0.0`]: { body: { _links: { self } } },
    });
    const release = { tag: 'v1.0.0', sha: 'a'.repeat(40), title: 'v1.0.0', body: 'Notes' };
    expect(await gitlabForge({ repo, token: 't', fetch: existing }).createRelease?.(release)).toBe(
      self,
    );
    const fresh = recordedFetch({
      [`POST ${api}/releases`]: { status: 201, body: { _links: { self } } },
    });
    expect(await gitlabForge({ repo, token: 't', fetch: fresh }).createRelease?.(release)).toBe(
      self,
    );
    expect(JSON.parse(String(fresh.mock.calls.at(-1)?.[1].body))).toEqual({
      tag_name: 'v1.0.0',
      ref: 'a'.repeat(40),
      name: 'v1.0.0',
      description: 'Notes',
    });
  });

  it('reads refs, releases, and comparisons of another project', async () => {
    const fetch = recordedFetch({
      [`GET ${other}/repository/commits/v2`]: { body: { id: 'f'.repeat(40) } },
      [`GET ${other}/releases/permalink/latest`]: { body: { tag_name: 'v2.1.0' } },
      [`GET ${other}/repository/compare?from=v1&to=v2`]: {
        body: { diffs: [{ new_path: 'a.sh', diff: '@@ -1 +1 @@' }] },
      },
    });
    const forge = gitlabForge({ repo, token: 't', fetch });
    expect(await forge.resolveRef('tools/lint', 'v2')).toBe('f'.repeat(40));
    expect(await forge.resolveRef('tools/lint', 'v9')).toBeUndefined();
    expect(await forge.latestRelease('tools/lint')).toBe('v2.1.0');
    expect(await forge.compare('tools/lint', 'v1', 'v2')).toEqual([
      { filename: 'a.sh', patch: '@@ -1 +1 @@' },
    ]);
  });

  it('lists merged and closed merge requests together, the hold, and changed files', async () => {
    const merged = { ...mergeRequest, iid: 5, state: 'merged', merged_at: '2026-12-02T00:00:00Z' };
    const closed = { ...mergeRequest, iid: 6, state: 'closed', closed_at: '2026-12-03T00:00:00Z' };
    const query = 'order_by=updated_at&sort=desc&per_page=100';
    const fetch = recordedFetch({
      [`GET ${api}/merge_requests?state=merged&${query}`]: { body: [merged] },
      [`GET ${api}/merge_requests?state=closed&${query}`]: { body: [closed] },
      [`GET ${api}/issues?state=opened&labels=tolva%3Ahold&per_page=1`]: { body: [] },
      [`GET ${api}/merge_requests?state=opened&labels=tolva%3Ahold&per_page=1`]: {
        body: [{ iid: 7 }],
      },
      [`GET ${api}/merge_requests/7/diffs?per_page=100`]: { body: [{ new_path: 'src/a.ts' }] },
    });
    const forge = gitlabForge({ repo, token: 't', fetch });
    expect((await forge.closedPullRequests()).map((pull) => [pull.number, pull.merged])).toEqual([
      [6, false],
      [5, true],
    ]);
    expect(await forge.hold()).toBe(7);
    expect(await forge.changedFiles(7)).toEqual(['src/a.ts']);
  });
});
