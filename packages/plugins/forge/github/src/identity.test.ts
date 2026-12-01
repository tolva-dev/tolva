import { describe, expect, it, vi } from 'vitest';
import { appPermissions } from './app-manifest.ts';
import { app, authorizationOf, fakeGitHub, repo, start } from './app.fixtures.ts';
import { githubForge } from './github.ts';
import { appAuth, type AppAuth } from './github-app.ts';
import { commitAuthor } from '@tolva/forge';
import { describeIdentity, resolveCredential, tolvaAuthor } from './identity.ts';

const bot = { name: 'tolva-bot[bot]', email: '99+tolva-bot[bot]@users.noreply.github.com' };
const run = vi.fn(async () => 'from-gh\n');

describe('resolveCredential', () => {
  it('acts as the installed app and refreshes its token', async () => {
    let now = start;
    const auth = appAuth({ fetch: fakeGitHub(), now: () => now });
    const credential = await resolveCredential({ repo, env: {}, run, app, auth });
    expect(credential.identity).toEqual({ kind: 'app', slug: 'tolva-bot', installationId: 7, bot });
    expect(await credential.token()).toBe('ghs_1');
    now = start + 58 * 60_000;
    expect(await credential.token()).toBe('ghs_2');
  });

  it.each([
    ['write', true],
    ['read', false],
  ])('posts check runs only when the installation grants checks: %s', async (checks, allowed) => {
    const permissions = { ...appPermissions, checks };
    const auth = appAuth({ fetch: fakeGitHub({ permissions }), now: () => start });
    const credential = await resolveCredential({ repo, env: {}, run, app, auth });
    expect(credential.checkRuns).toBe(allowed);
  });

  it('names the permissions the installation lacks as a problem', async () => {
    const permissions = { contents: 'read', metadata: 'read', issues: 'admin' };
    const auth = appAuth({ fetch: fakeGitHub({ permissions }), now: () => start });
    const credential = await resolveCredential({ repo, env: {}, run, app, auth });
    expect(credential.identity.kind).toBe('app');
    expect(credential.problem?.detail).toBe(
      'GitHub App tolva-bot lacks permissions tolva needs: contents: write, pull_requests: write, ' +
        'statuses: write, checks: write, workflows: write, actions: read',
    );
    expect(credential.problem?.fix).toContain('accept the new permissions');
  });

  it('falls back to the user token when the app is not installed', async () => {
    const auth = appAuth({ fetch: fakeGitHub({ installed: false }) });
    const env = { GH_TOKEN: 'user' };
    const credential = await resolveCredential({ repo, env, run, app, auth });
    expect(credential.identity).toEqual({
      kind: 'user',
      source: 'GH_TOKEN',
      uninstalledApp: 'tolva-bot',
      author: tolvaAuthor,
    });
    expect(await credential.token()).toBe('user');
  });

  it('uses the user token without reaching GitHub when no app is configured', async () => {
    const auth: AppAuth = { access: vi.fn() };
    const credential = await resolveCredential({ repo, env: {}, run, auth });
    expect(credential.identity).toEqual({
      kind: 'user',
      source: 'gh auth token',
      author: tolvaAuthor,
    });
    expect(await credential.token()).toBe('from-gh');
    expect(auth.access).not.toHaveBeenCalled();
  });
});

describe('identity helpers', () => {
  it('authors commits as the bot for an app, else as the forge names', () => {
    expect(commitAuthor({ kind: 'app', slug: 's', installationId: 1, bot })).toEqual(bot);
    expect(commitAuthor({ kind: 'user', source: 'GH_TOKEN', author: tolvaAuthor })).toEqual({
      name: 'tolva',
      email: 'tolva@users.noreply.github.com',
    });
    expect(commitAuthor({ kind: 'user', source: 'GH_TOKEN' })).toBeUndefined();
    expect(commitAuthor(undefined)).toBeUndefined();
  });

  it('describes the identity', () => {
    const appIdentity = { kind: 'app', slug: 's', installationId: 1, bot } as const;
    expect(describeIdentity(appIdentity, 'o/r')).toBe('GitHub App s (installation 1) on o/r');
    expect(describeIdentity({ kind: 'user', source: 'GITHUB_TOKEN' }, 'o/r')).toBe(
      'user token from GITHUB_TOKEN',
    );
  });
});

describe('githubForge with a token function', () => {
  it('asks for the token on each request and exposes the identity', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ default_branch: 'main' })));
    const token = vi.fn(async () => 'fresh');
    const identity = { kind: 'user', source: 'GH_TOKEN' } as const;
    const forge = githubForge({ repo, token, identity, fetch });
    await forge.defaultBranch();
    await forge.defaultBranch();
    expect(token).toHaveBeenCalledTimes(2);
    expect(authorizationOf(fetch.mock.calls[0] as never)).toBe('Bearer fresh');
    expect(forge.identity).toEqual(identity);
  });
});
