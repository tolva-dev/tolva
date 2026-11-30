import { describe, expect, it } from 'vitest';
import type { ChangeTrigger } from '@tolva/forge';
import { githubForge, type Fetch } from './github.ts';

type Routes = Record<string, unknown>;

/** A GitHub that answers each path with its body and ETag, and 304 when the ETag still matches. */
function fakeGitHub(initial: Routes) {
  let routes = initial;
  const calls: { path: string; etag: string | undefined }[] = [];
  const fetch: Fetch = async (url, init) => {
    const path = url.replace('https://api.github.com/repos/o/r', '');
    const route = Object.keys(routes).find((key) => path.split('?')[0] === key.split('?')[0]);
    const body = route === undefined ? undefined : routes[route];
    const etag = `"${JSON.stringify(body)}"`;
    const sent = (init.headers as Record<string, string>)['if-none-match'];
    calls.push({ path, etag: sent });
    if (body === undefined) return new Response('{}', { status: 404 });
    if (sent === etag) return new Response(null, { status: 304 });
    return new Response(JSON.stringify(body), { status: 200, headers: { etag } });
  };
  return { fetch, calls, set: (next: Routes) => (routes = { ...routes, ...next }) };
}

const pull = (number: number, updated: string, sha = `h${number}`, draft = false) => ({
  number,
  updated_at: updated,
  draft,
  head: { sha },
});

const base = (pulls: unknown[]): Routes => ({
  '': { default_branch: 'main' },
  '/pulls': pulls,
  '/commits/h1/status': { statuses: [{ context: 'ci', state: 'pending' }] },
  '/commits/h1/check-suites': { check_suites: [] },
  '/issues/comments': [],
  '/branches/main': { commit: { sha: 'b1' } },
});

async function twoLooks(after: Routes, pulls = [pull(1, 't1')]) {
  const github = fakeGitHub(base(pulls));
  const forge = githubForge({ repo: { owner: 'o', name: 'r' }, token: 't', fetch: github.fetch });
  const first = await forge.changes?.(undefined);
  github.set(after);
  github.calls.length = 0;
  const second = await forge.changes?.(first?.cursor);
  return { first, second, calls: github.calls };
}

describe('github changes', () => {
  it('takes a baseline first, then asks again only with ETags, which cost nothing', async () => {
    const { first, second, calls } = await twoLooks({});
    expect(first?.triggers).toEqual([]);
    expect(second?.triggers).toEqual([]);
    expect(
      calls.filter((call) => !call.path.startsWith('/issues/comments')).every((c) => c.etag),
    ).toBe(true);
  });

  it.each<[string, Routes, ChangeTrigger[]]>([
    [
      'an updated pull request',
      { '/pulls': [pull(1, 't2')] },
      [{ kind: 'pull-updated', number: 1, head: false }],
    ],
    [
      'a new head and a new pull request',
      {
        '/pulls': [pull(1, 't2', 'h9'), pull(2, 't2')],
        '/commits/h9/status': { statuses: [] },
        '/commits/h9/check-suites': { check_suites: [] },
        '/commits/h2/status': { statuses: [] },
        '/commits/h2/check-suites': { check_suites: [] },
      },
      [
        { kind: 'pull-updated', number: 1, head: true },
        { kind: 'pull-updated', number: 2, head: true },
      ],
    ],
    [
      'a status that finished',
      { '/commits/h1/status': { statuses: [{ context: 'ci', state: 'success' }] } },
      [{ kind: 'checks-completed', number: 1 }],
    ],
    [
      'a check suite that completed',
      {
        '/commits/h1/check-suites': {
          check_suites: [{ id: 4, status: 'completed', conclusion: 'success' }],
        },
      },
      [{ kind: 'checks-completed', number: 1 }],
    ],
    [
      'a check suite still running',
      {
        '/commits/h1/check-suites': {
          check_suites: [{ id: 4, status: 'in_progress', conclusion: null }],
        },
      },
      [],
    ],
    [
      'a new comment',
      {
        '/issues/comments': [
          {
            issue_url: 'https://api.github.com/repos/o/r/issues/9',
            body: '/tolva accept',
            updated_at: '2999-01-01T00:00:00Z',
          },
        ],
      },
      [{ kind: 'comment', number: 9, body: '/tolva accept', at: '2999-01-01T00:00:00Z' }],
    ],
    [
      'a merge to the default branch',
      { '/branches/main': { commit: { sha: 'b2' } } },
      [{ kind: 'base-moved', sha: 'b2' }],
    ],
  ])('names %s', async (_name, after, triggers) => {
    const { second } = await twoLooks(after);
    expect(second?.triggers).toEqual(triggers);
  });

  it('does not watch the checks of draft pull requests', async () => {
    const { calls } = await twoLooks({}, [pull(1, 't1', 'h1', true)]);
    expect(calls.some((call) => call.path.startsWith('/commits/'))).toBe(false);
  });
});
