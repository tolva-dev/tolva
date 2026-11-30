import { describe, expect, it, vi } from 'vitest';
import { githubForge, type Fetch } from './github.ts';

const repo = { owner: 'o', name: 'r' };
const queued = { name: 'tolva:queued', color: 'c5def5', description: 'waiting' };

describe('ensureLabels', () => {
  it('creates each label with its color and description', async () => {
    const fetch = vi.fn<Fetch>(async () => Response.json({}));
    await githubForge({ repo, token: 't', fetch }).ensureLabels?.([queued]);
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect([url, init?.method, JSON.parse(String(init?.body))]).toEqual([
      'https://api.github.com/repos/o/r/labels',
      'POST',
      queued,
    ]);
  });

  it('keeps a label the repository already has', async () => {
    const fetch = vi.fn<Fetch>(async () => new Response('{"errors":[]}', { status: 422 }));
    const forge = githubForge({ repo, token: 't', fetch });
    await expect(forge.ensureLabels?.([queued])).resolves.toBeUndefined();
  });

  it('fails on any other error', async () => {
    const fetch = vi.fn<Fetch>(async () => new Response('{}', { status: 403 }));
    const forge = githubForge({ repo, token: 't', fetch });
    await expect(forge.ensureLabels?.([queued])).rejects.toThrow('403');
  });
});
