import { describe, expect, it, vi } from 'vitest';
import { githubForge, type Fetch } from './github.ts';

const repo = { owner: 'o', name: 'r' };

function recording(response: (path: string) => Response) {
  return vi.fn<Fetch>(async (url) => response(url.replace('https://api.github.com/repos/o/r', '')));
}

describe('landing', () => {
  it('updates the branch against the expected head and merges a given sha with a merge commit', async () => {
    const fetch = recording((path) =>
      path.endsWith('/merge')
        ? Response.json({ merged: true, sha: 'm', message: 'ok' })
        : Response.json({}),
    );
    const forge = githubForge({ repo, token: 't', fetch });
    await forge.updateBranch(5, 'abc');
    expect(await forge.merge(5, 'abc', 'Merge #5')).toEqual({
      merged: true,
      sha: 'm',
      message: 'ok',
    });
    await forge.addLabels(5, ['tolva:needs-human']);
    const bodies = fetch.mock.calls.map(([url, init]) => [
      url.split('/repos/o/r')[1],
      init.method,
      JSON.parse(String(init.body)),
    ]);
    expect(bodies).toEqual([
      ['/pulls/5/update-branch', 'PUT', { expected_head_sha: 'abc' }],
      ['/pulls/5/merge', 'PUT', { sha: 'abc', merge_method: 'merge', commit_title: 'Merge #5' }],
      ['/issues/5/labels', 'POST', { labels: ['tolva:needs-human'] }],
    ]);
  });

  it('reports a refused merge instead of throwing', async () => {
    const forge = githubForge({
      repo,
      token: 't',
      fetch: recording(
        () => new Response('{"message":"Head branch was modified"}', { status: 409 }),
      ),
    });
    expect(await forge.merge(5, 'abc', 'x')).toMatchObject({
      merged: false,
      message: expect.stringContaining('409'),
    });
  });
});

describe('createReview', () => {
  it('posts a comment review on the given commit with line comments on the new side', async () => {
    const fetch = recording(() => Response.json({ html_url: 'review' }));
    const forge = githubForge({ repo, token: 't', fetch });
    const url = await forge.createReview(5, {
      commitId: 'abc',
      body: 'Summary',
      comments: [{ path: 'a.ts', line: 3, body: 'off by one' }],
    });
    expect(url).toBe('review');
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1].body))).toEqual({
      commit_id: 'abc',
      event: 'COMMENT',
      body: 'Summary',
      comments: [{ path: 'a.ts', line: 3, body: 'off by one', side: 'RIGHT' }],
    });
  });
});

describe('pull request listing, comments, bodies, and comparisons', () => {
  it('finds an open tolva:hold issue', async () => {
    const fetch = recording((path) =>
      Response.json(path.includes('labels=tolva%3Ahold') ? [{ number: 9 }] : []),
    );
    expect(await githubForge({ repo, token: 't', fetch }).hold()).toBe(9);
    const none = recording(() => Response.json([]));
    expect(await githubForge({ repo, token: 't', fetch: none }).hold()).toBeUndefined();
  });

  it('lists recently closed pull requests with whether they merged', async () => {
    const fetch = recording(() =>
      Response.json([
        {
          number: 4,
          user: { login: 'p' },
          head: { ref: 'a' },
          merged_at: '2026-11-01T00:00:00Z',
          closed_at: '2026-11-01T00:00:00Z',
          merge_commit_sha: 'm4',
        },
        {
          number: 5,
          user: { login: 'p' },
          head: { ref: 'b' },
          merged_at: null,
          closed_at: '2026-11-02T00:00:00Z',
          merge_commit_sha: 'm5',
        },
      ]),
    );
    const forge = githubForge({ repo, token: 't', fetch });
    expect(await forge.closedPullRequests()).toEqual([
      {
        number: 4,
        headRef: 'a',
        body: '',
        merged: true,
        closedAt: '2026-11-01T00:00:00Z',
        author: 'p',
        mergeCommit: 'm4',
      },
      {
        number: 5,
        headRef: 'b',
        body: '',
        merged: false,
        closedAt: '2026-11-02T00:00:00Z',
        author: 'p',
      },
    ]);
    expect(fetch.mock.calls[0]?.[0]).toContain('/pulls?state=closed&sort=updated&direction=desc');
  });

  it('lists review comments with their commit, outdated lines, and resolved threads', async () => {
    const threads = {
      data: {
        repository: {
          pullRequest: {
            reviewThreads: {
              nodes: [
                { isResolved: true, comments: { nodes: [{ databaseId: 2 }] } },
                { isResolved: false, comments: { nodes: [{ databaseId: 1 }] } },
              ],
            },
          },
        },
      },
    };
    const fetch = recording((path) =>
      path.endsWith('/graphql')
        ? Response.json(threads)
        : Response.json([
            {
              id: 1,
              user: { login: 'coderabbitai[bot]' },
              path: 'a.rs',
              line: 11,
              original_commit_id: 'abc',
              body: 'x',
            },
            { id: 2, user: null, path: 'b.rs', line: null, original_commit_id: 'def', body: 'y' },
          ]),
    );
    const forge = githubForge({ repo, token: 't', fetch });
    expect(await forge.reviewComments(3)).toEqual([
      {
        author: 'coderabbitai[bot]',
        path: 'a.rs',
        line: 11,
        commitId: 'abc',
        body: 'x',
        resolved: false,
      },
      { author: '', path: 'b.rs', line: null, commitId: 'def', body: 'y', resolved: true },
    ]);
    const unavailable = githubForge({
      repo,
      token: 't',
      fetch: recording((path) =>
        path.endsWith('/graphql')
          ? new Response('', { status: 504 })
          : Response.json([
              { id: 2, user: null, path: 'b', line: 1, original_commit_id: 'd', body: '' },
            ]),
      ),
    });
    expect((await unavailable.reviewComments(3))[0]?.resolved).toBe(false);
  });

  it('lists open pull requests and manages comments and bodies', async () => {
    const fetch = recording((path) => {
      if (path === '/pulls?state=open&per_page=100') {
        return Response.json([
          {
            number: 3,
            head: { sha: 'abc', ref: 'x', repo: { full_name: 'fork/r' } },
            draft: true,
            created_at: '2026-11-01T00:00:00Z',
          },
        ]);
      }
      if (path === '/issues/3/comments?per_page=100') return Response.json([{ body: 'hi' }]);
      if (path === '/issues/3/comments') return Response.json({ html_url: 'comment' });
      return Response.json({});
    });
    const forge = githubForge({ repo, token: 't', fetch });
    expect(await forge.openPullRequests()).toEqual([
      {
        number: 3,
        headSha: 'abc',
        headRef: 'x',
        headRepo: 'fork/r',
        draft: true,
        createdAt: '2026-11-01T00:00:00Z',
      },
    ]);
    expect(await forge.comments(3)).toEqual(['hi']);
    expect(await forge.comment(3, '@dependabot rebase')).toBe('comment');
    await forge.updateBody(3, 'new body');
    const last = fetch.mock.calls.at(-1);
    expect([
      last?.[0].split('/repos/o/r')[1],
      last?.[1].method,
      JSON.parse(String(last?.[1].body)),
    ]).toEqual(['/pulls/3', 'PATCH', { body: 'new body' }]);
  });

  it('compares refs of another repository', async () => {
    const fetch = vi.fn<Fetch>(async (url) =>
      url === 'https://api.github.com/repos/actions/checkout/compare/v6...v7'
        ? Response.json({ files: [{ filename: 'action.yml', patch: '+x' }] })
        : Response.json({}),
    );
    const forge = githubForge({ repo, token: 't', fetch });
    expect(await forge.compare('actions/checkout', 'v6', 'v7')).toEqual([
      { filename: 'action.yml', patch: '+x' },
    ]);
    expect(await forge.compare('actions/checkout', 'v7', 'v8')).toEqual([]);
  });
});

describe('changedFiles', () => {
  it('lists the files a pull request changes', async () => {
    const fetch = recording(() => Response.json([{ filename: 'a.ts' }, { filename: 'docs/b.md' }]));
    expect(await githubForge({ repo, token: 't', fetch }).changedFiles(5)).toEqual([
      'a.ts',
      'docs/b.md',
    ]);
  });
});

describe('reviews', () => {
  it('lists review bodies', async () => {
    const fetch = recording(() => Response.json([{ body: 'a' }, { body: null }]));
    expect(await githubForge({ repo, token: 't', fetch }).reviews(5)).toEqual(['a', '']);
  });

  it('lists submitted reviews with author, state, and commit, leaving out pending ones', async () => {
    const fetch = recording(() =>
      Response.json([
        { user: { login: 'bot[bot]' }, state: 'COMMENTED', commit_id: 'abc', body: 'Fine' },
        { user: null, state: 'CHANGES_REQUESTED', commit_id: null, body: null },
        { user: { login: 'me' }, state: 'PENDING', commit_id: 'abc', body: '' },
      ]),
    );
    expect(await githubForge({ repo, token: 't', fetch }).submittedReviews(5)).toEqual([
      { author: 'bot[bot]', state: 'commented', commitId: 'abc', body: 'Fine' },
      { author: '', state: 'changes_requested', commitId: '', body: '' },
    ]);
  });
});

describe('resolveRef', () => {
  it('resolves a ref of another repository to its commit, or nothing when unknown', async () => {
    const fetch = vi.fn<Fetch>(async (url) =>
      url === 'https://api.github.com/repos/actions/checkout/commits/v7'
        ? Response.json({ sha: 'abc' })
        : new Response('{}', { status: 404 }),
    );
    const forge = githubForge({ repo, token: 't', fetch });
    expect(await forge.resolveRef('actions/checkout', 'v7')).toBe('abc');
    expect(await forge.resolveRef('actions/checkout', 'nope')).toBeUndefined();
  });
});
