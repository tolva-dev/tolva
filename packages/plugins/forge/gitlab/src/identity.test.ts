import { CredentialError, MissingCredentialError } from '@tolva/forge';
import type { CredentialSources } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { gitlabCredential, instanceOf } from './identity.ts';
import { gitlabSettings } from './settings.ts';

const repo = { owner: 'team', name: 'app', baseUrl: 'https://gitlab.example.com' };

function sources(given: Partial<CredentialSources>): CredentialSources {
  return {
    env: {},
    home: '/home/me',
    settings: undefined,
    readFile: async (path) =>
      path === '/home/me/.gitlab-token' ? 'from-file\n' : Promise.reject(new Error('ENOENT')),
    run: async () => '',
    ...given,
  };
}

describe('gitlabCredential', () => {
  it.each([
    [{ env: { GITLAB_TOKEN: 'env' }, settings: { token: 'cfg' } }, 'env', 'GITLAB_TOKEN'],
    [{ settings: { token: 'cfg', tokenPath: '~/.gitlab-token' } }, 'cfg', 'forges.gitlab.token'],
    [{ settings: { tokenPath: '~/.gitlab-token' } }, 'from-file', 'forges.gitlab.tokenPath'],
  ])('resolves the token in order', async (given, token, source) => {
    const credential = await gitlabCredential(repo, sources(given));
    expect(await credential.token()).toBe(token);
    expect(credential.identity).toEqual({ kind: 'user', source });
    expect(credential.description).toBe(`GitLab access token from ${source} on team/app`);
    expect(credential.description).not.toContain(token);
  });

  it('says how to configure a token when none is found', async () => {
    await expect(gitlabCredential(repo, sources({}))).rejects.toBeInstanceOf(
      MissingCredentialError,
    );
  });

  it('names an unreadable token file and a setting of the wrong shape', async () => {
    const missing = sources({ settings: { tokenPath: '/nope' } });
    await expect(gitlabCredential(repo, missing)).rejects.toThrow(
      'cannot read the GitLab token file /nope',
    );
    const wrong = sources({ settings: { app: {} } });
    await expect(gitlabCredential(repo, wrong)).rejects.toBeInstanceOf(CredentialError);
  });

  it('talks to the configured address of the remote instance', async () => {
    const settings = { token: 't', url: 'https://gitlab.example.com/' };
    expect((await gitlabCredential(repo, sources({ settings }))).baseUrl).toBe(
      'https://gitlab.example.com',
    );
  });
});

describe('instanceOf', () => {
  it.each([
    [{}, 'https://gitlab.example.com'],
    [{ url: 'http://gitlab.example.com:8080' }, 'http://gitlab.example.com:8080'],
    [{ url: 'https://other.example.com' }, 'https://gitlab.example.com'],
  ])('with %o uses %s', (settings, expected) => {
    expect(instanceOf(repo, settings)).toBe(expected);
  });
});

describe('gitlabSettings', () => {
  it.each([
    ['nope', 'forges.gitlab must be a mapping'],
    [{ app: 1 }, 'forges.gitlab.app is not a setting'],
    [{ token: '' }, 'forges.gitlab.token must be a non-empty string'],
    [{ url: 'gitlab.example.com' }, 'forges.gitlab.url must start with https:// or http://'],
  ])('rejects %o', (settings, message) => {
    expect(() => gitlabSettings(settings)).toThrow(message);
  });

  it('accepts nothing and every setting', () => {
    expect(gitlabSettings(undefined)).toEqual({});
    const all = {
      url: 'https://g.example.com',
      token: 't',
      tokenPath: '~/t',
      answerToken: 'a',
      answerTokenPath: '~/a',
      webhookSecret: 'w',
      webhookSecretPath: '~/w',
    };
    expect(gitlabSettings(all)).toEqual(all);
  });
});
