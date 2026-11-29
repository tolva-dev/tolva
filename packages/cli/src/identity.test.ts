import type { AppAuth } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { botIdentity } from './git.ts';
import { appSettings, repoCredential, type IdentitySources } from './identity.ts';

function sources(overrides: Partial<IdentitySources> = {}): IdentitySources {
  return {
    env: {},
    home: '/home/user',
    owner: undefined,
    readFile: vi.fn(async (path: string) => `pem at ${path}`),
    ...overrides,
  };
}

const configured = { github: { app: { id: 123, privateKeyPath: '~/keys/tolva.pem' } } };

describe('appSettings', () => {
  it('is undefined when no app is configured', async () => {
    expect(await appSettings(sources())).toBeUndefined();
  });

  it('reads the app from the owner config, expanding ~ in the key path', async () => {
    expect(await appSettings(sources({ owner: configured }))).toEqual({
      id: '123',
      privateKey: 'pem at /home/user/keys/tolva.pem',
    });
  });

  it('lets TOLVA_APP_* override the owner config', async () => {
    const env = { TOLVA_APP_ID: '456', TOLVA_APP_PRIVATE_KEY_PATH: '/etc/tolva.pem' };
    expect(await appSettings(sources({ env, owner: configured }))).toEqual({
      id: '456',
      privateKey: 'pem at /etc/tolva.pem',
    });
  });

  it('requires a readable private key', async () => {
    await expect(appSettings(sources({ env: { TOLVA_APP_ID: '1' } }))).rejects.toThrow(
      'GitHub App 1 has no private key',
    );
    const readFile = async () => Promise.reject(new Error('ENOENT'));
    await expect(appSettings(sources({ owner: configured, readFile }))).rejects.toThrow(
      'cannot read the GitHub App private key /home/user/keys/tolva.pem: ENOENT',
    );
  });
});

describe('repoCredential', () => {
  it('passes the configured app to the auth', async () => {
    const access = vi.fn(async () => ({ slug: 's' }));
    const auth: AppAuth = { access };
    const credential = await repoCredential(
      { owner: 'o', name: 'r' },
      sources({ env: { GH_TOKEN: 'user' }, owner: configured }),
      auth,
    );
    expect(access).toHaveBeenCalledWith(
      { id: '123', privateKey: 'pem at /home/user/keys/tolva.pem' },
      { owner: 'o', name: 'r' },
    );
    expect(credential.identity).toEqual({ kind: 'user', source: 'GH_TOKEN', uninstalledApp: 's' });
  });
});

describe('botIdentity', () => {
  it('commits as tolva by default and as the given bot otherwise', () => {
    expect(botIdentity().GIT_AUTHOR_NAME).toBe('tolva');
    const bot = { name: 'b[bot]', email: '1+b[bot]@users.noreply.github.com' };
    expect(botIdentity(bot)).toEqual({
      GIT_AUTHOR_NAME: 'b[bot]',
      GIT_AUTHOR_EMAIL: '1+b[bot]@users.noreply.github.com',
      GIT_COMMITTER_NAME: 'b[bot]',
      GIT_COMMITTER_EMAIL: '1+b[bot]@users.noreply.github.com',
    });
  });
});
