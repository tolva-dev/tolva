import { CredentialError, MissingCredentialError } from '@tolva/forge';
import type { CredentialSources } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { bitbucketCredential } from './identity.ts';
import { bitbucketProvider } from './provider.ts';
import { bitbucketSettings } from './settings.ts';

const repo = { owner: 'team', name: 'app' };

function sources(given: Partial<CredentialSources>): CredentialSources {
  return {
    env: {},
    home: '/home/me',
    settings: undefined,
    readFile: async (path) =>
      path === '/home/me/.bitbucket-token' ? 'from-file\n' : Promise.reject(new Error('ENOENT')),
    run: async () => '',
    ...given,
  };
}

describe('bitbucketCredential', () => {
  it.each([
    [{ env: { BITBUCKET_TOKEN: 'env' }, settings: { token: 'cfg' } }, 'env', 'BITBUCKET_TOKEN'],
    [
      { settings: { token: 'cfg', tokenPath: '~/.bitbucket-token' } },
      'cfg',
      'forges.bitbucket.token',
    ],
    [{ settings: { tokenPath: '~/.bitbucket-token' } }, 'from-file', 'forges.bitbucket.tokenPath'],
  ])('resolves the token in order', async (given, token, source) => {
    const credential = await bitbucketCredential(repo, sources(given));
    expect(await credential.token()).toBe(token);
    expect(credential.identity).toEqual({ kind: 'user', source });
    expect(credential.description).toBe(`Bitbucket access token from ${source} on team/app`);
    expect(credential).not.toHaveProperty('username');
  });

  it('carries the account of an API token, from the environment first', async () => {
    const settings = { token: 't', username: 'cfg@example.com' };
    const fromConfig = await bitbucketCredential(repo, sources({ settings }));
    expect(fromConfig).toMatchObject({ username: 'cfg@example.com' });
    expect(fromConfig.description).toContain('API token');
    const env = { BITBUCKET_USERNAME: 'env@example.com' };
    expect(await bitbucketCredential(repo, sources({ env, settings }))).toMatchObject({
      username: 'env@example.com',
    });
  });

  it('says how to configure a token when none is found', async () => {
    await expect(bitbucketCredential(repo, sources({}))).rejects.toBeInstanceOf(
      MissingCredentialError,
    );
  });

  it('names an unreadable token file and a setting of the wrong shape', async () => {
    const missing = sources({ settings: { tokenPath: '/nope' } });
    await expect(bitbucketCredential(repo, missing)).rejects.toThrow(
      'cannot read the Bitbucket token file /nope',
    );
    const wrong = sources({ settings: { url: 'https://x' } });
    await expect(bitbucketCredential(repo, wrong)).rejects.toBeInstanceOf(CredentialError);
  });
});

describe('bitbucketSettings', () => {
  it.each([
    ['nope', 'forges.bitbucket must be a mapping'],
    [{ app: 1 }, 'forges.bitbucket.app is not a setting'],
    [{ username: '' }, 'forges.bitbucket.username must be a non-empty string'],
  ])('rejects %o', (settings, message) => {
    expect(() => bitbucketSettings(settings)).toThrow(message);
  });

  it('accepts nothing and every setting', () => {
    expect(bitbucketSettings(undefined)).toEqual({});
    const all = { token: 't', tokenPath: '~/t', username: 'me@example.com' };
    expect(bitbucketSettings(all)).toEqual(all);
  });
});

describe('bitbucketProvider', () => {
  const provider = bitbucketProvider();

  it('opens a bitbucket.org repository with Basic auth for an API token', async () => {
    const found = provider.matches('git@bitbucket.org:team/app.git');
    expect(found).toEqual(repo);
    const settings = { token: 'secret', username: 'me@example.com' };
    const forge = provider.open(repo, await bitbucketCredential(repo, sources({ settings })));
    expect(forge.web.commit).toBe('https://bitbucket.org/team/app/commits/{sha}');
    expect(await forge.pushTarget?.()).toMatchObject({ username: 'x-bitbucket-api-token-auth' });
  });

  it('keeps Bitbucket variables out of agent environments', () => {
    expect(provider.credentialEnvPrefixes).toContain('BITBUCKET_');
  });
});
