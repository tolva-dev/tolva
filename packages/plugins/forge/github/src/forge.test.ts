import { describe, expect, it, vi } from 'vitest';
import { githubForge, type Fetch } from './github.ts';
import { slugOf } from '@tolva/forge';
import { cloneUrl, parseRemote } from './remote.ts';
import { resolveToken } from './token.ts';

describe('parseRemote', () => {
  it.each([
    'git@github.com:tolva-dev/tolva.git',
    'ssh://git@github.com/tolva-dev/tolva.git',
    'https://github.com/tolva-dev/tolva.git',
    'https://x-access-token:abc@github.com/tolva-dev/tolva',
    'https://github.com/tolva-dev/tolva/',
  ])('parses %s', (url) => {
    const repo = parseRemote(url);
    expect(repo && slugOf(repo)).toBe('tolva-dev/tolva');
  });

  it('ignores other hosts', () => {
    expect(parseRemote('https://gitlab.com/a/b.git')).toBeUndefined();
  });

  it('clones over HTTPS', () => {
    expect(cloneUrl('o/r')).toBe('https://github.com/o/r.git');
  });
});

describe('resolveToken', () => {
  it('prefers GH_TOKEN, then GITHUB_TOKEN, then gh auth token', async () => {
    const run = vi.fn(async () => 'from-gh\n');
    expect(await resolveToken({ GH_TOKEN: 'a', GITHUB_TOKEN: 'b' }, run)).toBe('a');
    expect(await resolveToken({ GITHUB_TOKEN: 'b' }, run)).toBe('b');
    expect(await resolveToken({}, run)).toBe('from-gh');
    expect(run).toHaveBeenCalledWith('gh', ['auth', 'token']);
  });

  it('explains how to provide a token when none is found', async () => {
    await expect(resolveToken({}, async () => Promise.reject(new Error('no gh')))).rejects.toThrow(
      'set GH_TOKEN',
    );
  });
});

describe('githubForge', () => {
  const repo = { owner: 'o', name: 'r' };
  const respond = (body: unknown, status = 200) =>
    vi.fn<Fetch>(async () => new Response(JSON.stringify(body), { status }));

  it('reads the default branch with the token', async () => {
    const fetch = respond({ default_branch: 'main' });
    expect(await githubForge({ repo, token: 't', fetch }).defaultBranch()).toBe('main');
    expect(fetch).toHaveBeenCalledWith(
      'https://api.github.com/repos/o/r',
      expect.objectContaining({ method: 'GET' }),
    );
    expect(fetch.mock.calls[0]?.[1]?.headers).toMatchObject({ authorization: 'Bearer t' });
  });

  it('finds and creates pull requests', async () => {
    const pull = { number: 7, html_url: 'https://github.com/o/r/pull/7' };
    expect(
      await githubForge({ repo, token: 't', fetch: respond([pull]) }).findOpenPullRequest('x'),
    ).toEqual({
      number: 7,
      url: pull.html_url,
    });
    expect(
      await githubForge({ repo, token: 't', fetch: respond([]) }).findOpenPullRequest('x'),
    ).toBeUndefined();
    const create = respond(pull, 201);
    const input = { head: 'x', base: 'main', title: 'T', body: 'B' };
    expect(
      (await githubForge({ repo, token: 't', fetch: create }).createPullRequest(input)).number,
    ).toBe(7);
    expect(JSON.parse(String(create.mock.calls[0]?.[1]?.body))).toEqual(input);
  });

  it('pushes over HTTPS with the same token as the API, kept out of the URL', async () => {
    const forge = githubForge({ repo, token: async () => 'fresh', fetch: respond({}) });
    expect(await forge.pushTarget?.()).toEqual({
      url: 'https://github.com/o/r.git',
      username: 'x-access-token',
      password: 'fresh',
    });
  });

  it('surfaces API errors with status and body', async () => {
    const forge = githubForge({ repo, token: 't', fetch: respond({ message: 'Not Found' }, 404) });
    await expect(forge.defaultBranch()).rejects.toThrow(
      'GitHub GET  failed: 404 {"message":"Not Found"}',
    );
  });
});
