import { describe, expect, it, vi } from 'vitest';
import { githubForge, type Fetch } from './github.ts';

describe('api', () => {
  const repo = { owner: 'o', name: 'r' };

  it('reads JSON and bytes under the repository with the forge token, and only with GET', async () => {
    const fetch = vi.fn<Fetch>(async (url) =>
      url.endsWith('/zip') ? new Response('PK') : Response.json({ ok: true }),
    );
    const api = githubForge({ repo, token: 't', fetch }).api;
    expect(api?.forge).toBe('github');
    expect(await api?.json('/actions/runs')).toEqual({ ok: true });
    expect(new TextDecoder().decode(await api?.bytes('/actions/artifacts/1/zip'))).toBe('PK');
    expect(fetch.mock.calls.map(([url, init]) => [url, init.method])).toEqual([
      ['https://api.github.com/repos/o/r/actions/runs', 'GET'],
      ['https://api.github.com/repos/o/r/actions/artifacts/1/zip', 'GET'],
    ]);
    expect(fetch.mock.calls[0]?.[1].headers).toMatchObject({ authorization: 'Bearer t' });
  });

  it('surfaces download failures', async () => {
    const fetch = vi.fn<Fetch>(async () => new Response('gone', { status: 410 }));
    await expect(githubForge({ repo, token: 't', fetch }).api?.bytes('/x')).rejects.toThrow(
      'failed: 410',
    );
  });
});
