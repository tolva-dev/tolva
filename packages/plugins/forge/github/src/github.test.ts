import { describe, expect, it, vi } from 'vitest';
import { githubForge, type Fetch } from './github.ts';

const repo = { owner: 'o', name: 'r' };

describe('latestRelease', () => {
  it('reads the latest release tag of another repository, or nothing when it has none', async () => {
    const fetch = vi.fn<Fetch>(async (url) =>
      url === 'https://api.github.com/repos/actions/checkout/releases/latest'
        ? Response.json({ tag_name: 'v7.0.1' })
        : new Response('{}', { status: 404 }),
    );
    const forge = githubForge({ repo, token: 't', fetch });
    expect(await forge.latestRelease?.('actions/checkout')).toBe('v7.0.1');
    expect(await forge.latestRelease?.('acme/unreleased')).toBeUndefined();
  });
});
