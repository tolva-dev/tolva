import { describe, expect, it, vi } from 'vitest';
import { githubForge, type Fetch } from './github.ts';

const repo = { owner: 'o', name: 'r' };
const routed = (routes: Record<string, [unknown, number?]>) =>
  vi.fn<Fetch>(async (url) => {
    const [body, status = 200] = routes[url.replace('https://api.github.com/repos/o/r', '')] ?? [
      { message: 'Not Found' },
      404,
    ];
    return new Response(JSON.stringify(body), { status });
  });

describe('githubForge people', () => {
  it('reads pull request comments with their authors and times', async () => {
    const fetch = routed({
      '/issues/5/comments?per_page=100': [
        [
          { user: { login: 'owner' }, body: '/tolva accept', created_at: '2026-11-30T11:00:00Z' },
          { user: null, body: null, created_at: '2026-11-30T12:00:00Z' },
        ],
      ],
    });
    expect(await githubForge({ repo, token: 't', fetch }).issueComments(5)).toEqual([
      { author: 'owner', body: '/tolva accept', createdAt: '2026-11-30T11:00:00Z' },
      { author: '', body: '', createdAt: '2026-11-30T12:00:00Z' },
    ]);
  });

  it.each([
    ['admin', true],
    ['maintain', true],
    ['write', true],
    ['triage', false],
    ['read', false],
    ['none', false],
  ])('counts the %s permission as write access: %s', async (permission, expected) => {
    const fetch = routed({ '/collaborators/someone/permission': [{ permission }] });
    expect(await githubForge({ repo, token: 't', fetch }).canWrite('someone')).toBe(expected);
  });

  it('denies write access when GitHub cannot answer', async () => {
    expect(await githubForge({ repo, token: 't', fetch: routed({}) }).canWrite('x')).toBe(false);
  });

  it("reads the head commit's committer date", async () => {
    const fetch = routed({
      '/commits/abc': [{ commit: { committer: { date: '2026-11-30T10:00:00Z' } } }],
    });
    const forge = githubForge({ repo, token: 't', fetch });
    expect(await forge.commitDate('abc')).toBe('2026-11-30T10:00:00Z');
    expect(await forge.commitDate('missing')).toBeUndefined();
  });
});
