import { describe, expect, it, vi } from 'vitest';
import { githubForge, type Fetch } from './github.ts';

const repo = { owner: 'o', name: 'r' };
const release = { tag: 'v1.2.0', sha: 'abc', title: 'v1.2.0', body: 'notes' };

describe('createRelease', () => {
  it('creates the tag and its release at the commit', async () => {
    const fetch = vi.fn<Fetch>(async (url) =>
      String(url).includes('/tags/')
        ? new Response('{}', { status: 404 })
        : Response.json({ html_url: 'https://github.com/o/r/releases/tag/v1.2.0' }),
    );
    const url = await githubForge({ repo, token: 't', fetch }).createRelease?.(release);
    const [, init] = fetch.mock.calls[1] ?? [];
    expect(url).toBe('https://github.com/o/r/releases/tag/v1.2.0');
    expect(JSON.parse(String(init?.body))).toEqual({
      ...{ tag_name: 'v1.2.0', target_commitish: 'abc', name: 'v1.2.0', body: 'notes' },
    });
  });

  it('keeps a release the tag already has', async () => {
    const fetch = vi.fn<Fetch>(async () => Response.json({ html_url: 'existing' }));
    const url = await githubForge({ repo, token: 't', fetch }).createRelease?.(release);
    expect([url, fetch.mock.calls.length]).toEqual(['existing', 1]);
  });

  it('fails on any other error', async () => {
    const fetch = vi.fn<Fetch>(async () => new Response('{}', { status: 403 }));
    const forge = githubForge({ repo, token: 't', fetch });
    await expect(forge.createRelease?.(release)).rejects.toThrow('403');
  });
});
