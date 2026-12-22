import { describe, expect, it, vi } from 'vitest';
import { client, nextPage, type Fetch } from './client.ts';
import { githubForge } from './github.ts';

const repo = { owner: 'o', name: 'r' };
const page = (body: unknown[], next?: string) =>
  Response.json(body, { headers: next ? { link: `<${next}>; rel="next", <x>; rel="last"` } : {} });

describe('client', () => {
  it('follows the next pages of a full-page list and answers them as one', async () => {
    const fetch = vi
      .fn<Fetch>()
      .mockResolvedValueOnce(page([1], 'https://api.github.com/p2'))
      .mockResolvedValueOnce(page([2], 'https://api.github.com/p3'))
      .mockResolvedValueOnce(page([3]));
    const request = client({ repo, token: 't', fetch });
    expect(await request('GET', '/pulls?state=open&per_page=100')).toEqual([1, 2, 3]);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      'https://api.github.com/repos/o/r/pulls?state=open&per_page=100',
      'https://api.github.com/p2',
      'https://api.github.com/p3',
    ]);
  });

  it('reads one page of a list that asked for fewer', async () => {
    const fetch = vi.fn<Fetch>(async () => page([1], 'https://api.github.com/p2'));
    expect(await client({ repo, token: 't', fetch })('GET', '/issues?per_page=1')).toEqual([1]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('never follows a next link off the API, where the token would go', async () => {
    const fetch = vi.fn<Fetch>(async () => page([1], 'https://elsewhere.example/p2'));
    expect(await client({ repo, token: 't', fetch })('GET', '/pulls?per_page=100')).toEqual([1]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('reads the next link of a Link header', () => {
    expect(nextPage(page([], 'https://n'))).toBe('https://n');
    expect(nextPage(page([]))).toBeUndefined();
  });
});

describe('githubForge reads', () => {
  it('asks a read again with its ETag, so an unchanged answer costs no quota', async () => {
    const fetch = vi.fn<Fetch>(async (_url, init) =>
      new Headers(init.headers).get('if-none-match') === '"e"'
        ? new Response(null, { status: 304 })
        : Response.json({ default_branch: 'main' }, { headers: { etag: '"e"' } }),
    );
    const forge = githubForge({ repo, token: 't', fetch, etags: new Map() });
    expect([await forge.defaultBranch(), await forge.defaultBranch()]).toEqual(['main', 'main']);
    expect(
      fetch.mock.calls.map(([, init]) => new Headers(init.headers).has('if-none-match')),
    ).toEqual([false, true]);
  });
});
