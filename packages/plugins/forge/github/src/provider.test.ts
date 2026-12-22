import { CredentialError, MissingCredentialError } from '@tolva/forge';
import type { CredentialSources } from '@tolva/plugin';
import { describe, expect, it, vi } from 'vitest';
import type { AppAuth } from './github-app.ts';
import { githubCredential, githubProvider } from './provider.ts';
import { appSettings, githubSettings } from './settings.ts';

function sources(overrides: Partial<CredentialSources> = {}): CredentialSources {
  return {
    env: {},
    home: '/home/user',
    settings: undefined,
    readFile: vi.fn(async (path: string) => `pem at ${path}`),
    run: vi.fn(async () => ''),
    ...overrides,
  };
}

const configured = { app: { id: 123, privateKeyPath: '~/keys/tolva.pem' } };
const repo = { owner: 'o', name: 'r' };

describe('appSettings', () => {
  it('is undefined when no app is configured', async () => {
    expect(await appSettings(sources())).toBeUndefined();
  });

  it('reads the app from the owner config, expanding ~ in the key path', async () => {
    expect(await appSettings(sources({ settings: configured }))).toEqual({
      id: '123',
      privateKey: 'pem at /home/user/keys/tolva.pem',
    });
  });

  it('lets TOLVA_APP_* override the owner config', async () => {
    const env = { TOLVA_APP_ID: '456', TOLVA_APP_PRIVATE_KEY_PATH: '/etc/tolva.pem' };
    expect(await appSettings(sources({ env, settings: configured }))).toEqual({
      id: '456',
      privateKey: 'pem at /etc/tolva.pem',
    });
  });

  it('requires a readable private key', async () => {
    await expect(appSettings(sources({ env: { TOLVA_APP_ID: '1' } }))).rejects.toThrow(
      'GitHub App 1 has no private key',
    );
    const readFile = async () => Promise.reject(new Error('ENOENT'));
    await expect(appSettings(sources({ settings: configured, readFile }))).rejects.toThrow(
      'cannot read the GitHub App private key /home/user/keys/tolva.pem: ENOENT',
    );
  });
});

describe('githubSettings', () => {
  it.each([
    [undefined, {}],
    [{}, {}],
    [configured, configured],
    [
      { app: { id: 'tolva', privateKeyPath: '/k.pem' } },
      { app: { id: 'tolva', privateKeyPath: '/k.pem' } },
    ],
  ])('accepts %j', (settings, expected) => {
    expect(githubSettings(settings)).toEqual(expected);
  });

  it.each([
    ['a list', [], 'forges.github must be a mapping'],
    ['an unknown key', { token: 't' }, 'forges.github.token is not a setting'],
    ['an app that is not a mapping', { app: 1 }, 'forges.github.app must be a mapping'],
    [
      'an unknown app key',
      { app: { ...configured.app, secret: 's' } },
      'forges.github.app.secret is not a setting',
    ],
    ['a zero id', { app: { id: 0, privateKeyPath: '/k' } }, 'forges.github.app.id must be'],
    ['no key path', { app: { id: 1 } }, 'forges.github.app.privateKeyPath must be'],
  ])('rejects %s', (_, settings, message) => {
    expect(() => githubSettings(settings)).toThrow(message);
  });
});

describe('githubCredential', () => {
  it('passes the configured app to the auth and flags it when not installed', async () => {
    const access = vi.fn(async () => ({ slug: 's' }));
    const env = { GH_TOKEN: 'user' };
    const credential = await githubCredential(repo, sources({ env, settings: configured }), {
      access,
    });
    expect(access).toHaveBeenCalledWith(
      { id: '123', privateKey: 'pem at /home/user/keys/tolva.pem' },
      repo,
    );
    expect(credential.identity).toMatchObject({
      kind: 'user',
      source: 'GH_TOKEN',
      uninstalledApp: 's',
    });
    expect(credential.problem).toEqual({
      detail: 'GitHub App s is not installed on o/r; acting as the user token from GH_TOKEN',
      fix: 'Install the GitHub App s on o/r',
    });
  });

  it('says how to provide a token when there is none', async () => {
    const auth: AppAuth = { access: vi.fn() };
    const missing = await githubCredential(repo, sources(), auth).catch((error) => error);
    expect(missing).toBeInstanceOf(MissingCredentialError);
    expect(missing.summary).toBe('no GitHub credentials; commands that reach GitHub will fail');
  });

  it('turns other failures into credential errors with a fix', async () => {
    const auth: AppAuth = { access: vi.fn(async () => Promise.reject(new Error('401'))) };
    const failed = await githubCredential(repo, sources({ settings: configured }), auth).catch(
      (error) => error,
    );
    expect(failed).toBeInstanceOf(CredentialError);
    expect(failed.message).toBe('401');
    expect(failed.fix).toContain('forges.github.app');
  });
});

describe('githubProvider', () => {
  it('matches github.com remotes and opens a forge acting as the credential', () => {
    const provider = githubProvider({ access: vi.fn() });
    expect(provider.matches('git@github.com:o/r.git')).toEqual(repo);
    expect(provider.cloneUrl?.('o/r')).toBe('https://github.com/o/r.git');
    expect(provider.site?.(repo).web.pull).toBe('https://github.com/o/r/pull/{number}');
    const identity = { kind: 'user', source: 'GH_TOKEN' } as const;
    const credential = { identity, token: async () => 't', description: 'user token' };
    expect(provider.open(repo, credential).identity).toEqual(identity);
  });
});
