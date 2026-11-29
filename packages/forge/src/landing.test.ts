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
