import { describe, expect, it, vi } from 'vitest';
import { botIdentity } from '../git/git.ts';
import { repoCredential, type ForgeEntry, type IdentitySources } from './identity.ts';

function sources(overrides: Partial<IdentitySources> = {}): IdentitySources {
  return {
    env: { GH_TOKEN: 'user' },
    home: '/home/user',
    owner: undefined,
    readFile: vi.fn(async (path: string) => `pem at ${path}`),
    ...overrides,
  };
}

const repo = { owner: 'o', name: 'r' };
const identity = { kind: 'user', source: 'GH_TOKEN' } as const;

function provider(credential?: ForgeEntry['credential']): ForgeEntry {
  return {
    id: 'github',
    matches: () => undefined,
    open: vi.fn(),
    ...(credential && { credential }),
  };
}

describe('repoCredential', () => {
  it('hands the forge its owner config section and the environment', async () => {
    const credential = vi.fn(async () => ({ identity, token: async () => 't', description: 'd' }));
    const owner = { github: { app: { id: 1, privateKeyPath: '/k.pem' } } };
    expect((await repoCredential(provider(credential), repo, sources({ owner }))).identity).toBe(
      identity,
    );
    expect(credential).toHaveBeenCalledWith(
      repo,
      expect.objectContaining({ env: { GH_TOKEN: 'user' }, settings: owner.github }),
    );
  });

  it('fails for a forge that cannot resolve a credential', async () => {
    await expect(repoCredential(provider(), repo, sources())).rejects.toThrow(
      'forge github cannot resolve a credential',
    );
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
