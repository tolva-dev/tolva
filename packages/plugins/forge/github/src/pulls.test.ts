import { describe, expect, it, vi } from 'vitest';
import { githubForge, type Fetch } from './github.ts';
import { mergeabilityOf } from './pulls.ts';

type Route = [method: string, path: string, body: unknown];

function routed(routes: Route[]) {
  return vi.fn<Fetch>(async (url, init) => {
    const path = url.replace('https://api.github.com/repos/o/r', '');
    const route = routes.find(
      ([method, routePath]) => method === init.method && routePath === path,
    );
    return route
      ? new Response(JSON.stringify(route[2]))
      : new Response('missing', { status: 404 });
  });
}

const repo = { owner: 'o', name: 'r' };

describe('pull requests and checks', () => {
  it('reads pull request details', async () => {
    const pull = {
      number: 4,
      html_url: 'u',
      title: 'T',
      body: null,
      user: { login: 'dependabot[bot]' },
      head: { sha: 'abc', ref: 'dep' },
      base: { ref: 'main', sha: 'def' },
      draft: false,
      labels: [{ name: 'deps' }],
      mergeable: true,
      mergeable_state: 'unstable',
    };
    const forge = githubForge({ repo, token: 't', fetch: routed([['GET', '/pulls/4', pull]]) });
    expect(await forge.pullRequest(4)).toEqual({
      number: 4,
      url: 'u',
      title: 'T',
      body: '',
      author: 'dependabot[bot]',
      headSha: 'abc',
      headRef: 'dep',
      headRepo: '',
      baseRef: 'main',
      baseSha: 'def',
      draft: false,
      labels: ['deps'],
      mergeability: 'clean',
      state: 'open',
    });
  });

  it.each([
    [{ state: 'open' }, 'open'],
    [{ state: 'closed', merged_at: null }, 'closed'],
    [{ state: 'closed', merged_at: '2026-11-01T00:00:00Z' }, 'merged'],
  ] as const)('reads the state of %o as %s', async (fields, expected) => {
    const pull = {
      number: 4,
      html_url: 'u',
      title: 'T',
      body: null,
      user: { login: 'a' },
      head: { sha: 'abc', ref: 'dep' },
      base: { ref: 'main' },
      draft: false,
      labels: [],
      mergeable: null,
      mergeable_state: 'unknown',
      ...fields,
    };
    const forge = githubForge({ repo, token: 't', fetch: routed([['GET', '/pulls/4', pull]]) });
    expect((await forge.pullRequest(4)).state).toBe(expected);
  });

  it.each([
    [true, 'clean', 'clean'],
    [true, 'has_hooks', 'clean'],
    [true, 'behind', 'behind'],
    [false, 'dirty', 'conflict'],
    [false, 'blocked', 'blocked'],
    [true, 'draft', 'blocked'],
    [null, 'unknown', 'unknown'],
  ] as const)('normalizes mergeable %s and %s to %s', (mergeable, state, expected) => {
    expect(mergeabilityOf({ mergeable, mergeable_state: state })).toBe(expected);
  });

  it('merges check runs and commit statuses into conclusions', async () => {
    const fetch = routed([
      [
        'GET',
        '/commits/abc/check-runs?per_page=100',
        {
          check_runs: [
            { name: 'ci', status: 'completed', conclusion: 'success', html_url: 'a' },
            {
              ...{ name: 'lint', status: 'in_progress', conclusion: null, html_url: 'b' },
              started_at: '2026-12-06T01:00:00Z',
            },
            { name: 'e2e', status: 'completed', conclusion: 'timed_out', html_url: 'c' },
            { name: 'docs', status: 'completed', conclusion: 'skipped', html_url: 'd' },
            {
              name: 'info',
              status: 'completed',
              conclusion: 'neutral',
              html_url: 'e',
              output: { title: 'Review rate limited' },
            },
          ],
        },
      ],
      [
        'GET',
        '/commits/abc/status?per_page=100',
        {
          statuses: [
            {
              context: 'circleci',
              state: 'success',
              target_url: 'f',
              description: 'tolva: needs a decision',
              updated_at: '2026-12-13T02:00:00Z',
            },
            { context: 'legacy', state: 'pending', target_url: null },
            { context: 'broken', state: 'error', target_url: null },
          ],
        },
      ],
    ]);
    const checks = await githubForge({ repo, token: 't', fetch }).checks('abc');
    expect(checks.map((c) => [c.name, c.conclusion])).toEqual([
      ['ci', 'success'],
      ['lint', 'pending'],
      ['e2e', 'failure'],
      ['docs', 'skipped'],
      ['info', 'neutral'],
      ['circleci', 'success'],
      ['legacy', 'pending'],
      ['broken', 'failure'],
    ]);
    expect(checks.find((c) => c.name === 'info')?.title).toBe('Review rate limited');
    expect(checks.find((c) => c.name === 'circleci')?.description).toBe('tolva: needs a decision');
    expect(checks.find((c) => c.name === 'lint')?.at).toBe('2026-12-06T01:00:00Z');
    expect(checks.find((c) => c.name === 'circleci')?.at).toBe('2026-12-13T02:00:00Z');
    expect(checks.find((c) => c.name === 'ci')?.at).toBeUndefined();
  });

  it('sets a commit status with a truncated description', async () => {
    const fetch = routed([['POST', '/statuses/abc', {}]]);
    await githubForge({ repo, token: 't', fetch }).setStatus(
      'abc',
      'tolva/verify',
      'success',
      'x'.repeat(200),
    );
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1].body))).toMatchObject({
      context: 'tolva/verify',
      state: 'success',
      description: 'x'.repeat(140),
    });
  });

  it('sends a passing gate state a commit status cannot take as success', async () => {
    const fetch = routed([['POST', '/statuses/abc', {}]]);
    await githubForge({ repo, token: 't', fetch }).setStatus('abc', 'tolva/review', 'skipped', '');
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1].body)).state).toBe('success');
  });

  it('updates the marked comment when present and creates one otherwise', async () => {
    const existing = routed([
      [
        'GET',
        '/issues/4/comments?per_page=100',
        [{ id: 9, body: '<!-- m -->\nold', html_url: 'old' }],
      ],
      ['PATCH', '/issues/comments/9', { html_url: 'updated' }],
    ]);
    expect(
      await githubForge({ repo, token: 't', fetch: existing }).upsertComment(
        4,
        '<!-- m -->',
        'new',
      ),
    ).toBe('updated');
    const none = routed([
      ['GET', '/issues/4/comments?per_page=100', [{ id: 1, body: 'other', html_url: 'x' }]],
      ['POST', '/issues/4/comments', { html_url: 'created' }],
    ]);
    expect(
      await githubForge({ repo, token: 't', fetch: none }).upsertComment(4, '<!-- m -->', 'new'),
    ).toBe('created');
    expect(JSON.parse(String(none.mock.calls[1]?.[1].body))).toEqual({ body: '<!-- m -->\nnew' });
  });
});
