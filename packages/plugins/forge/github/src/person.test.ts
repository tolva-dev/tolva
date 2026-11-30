import { CredentialError } from '@tolva/forge';
import type { CredentialSources } from '@tolva/plugin';
import { describe, expect, it, vi } from 'vitest';
import { personCredential } from './person.ts';
import { githubProvider } from './provider.ts';

const repo = { owner: 'o', name: 'r' };

function sources(overrides: Partial<CredentialSources> = {}): CredentialSources {
  return {
    env: {},
    home: '/home/user',
    settings: undefined,
    readFile: vi.fn(async () => 'pem'),
    run: vi.fn(async () => ''),
    ...overrides,
  };
}

describe('personCredential', () => {
  it('uses the user token even when an app is configured', async () => {
    const env = { GH_TOKEN: 'mine', TOLVA_APP_ID: '1' };
    const credential = await personCredential(repo, sources({ env }));
    expect(credential.identity).toEqual({ kind: 'user', source: 'GH_TOKEN' });
    expect(await credential.token()).toBe('mine');
  });

  it('falls back to gh auth token', async () => {
    const run = vi.fn(async () => 'from-gh\n');
    const credential = await personCredential(repo, sources({ run }));
    expect(await credential.token()).toBe('from-gh');
    expect(run).toHaveBeenCalledWith('gh', ['auth', 'token']);
  });

  it.each([
    [{}, 'no personal GitHub token to answer with'],
    [
      { settings: { app: { id: 7, privateKeyPath: 'k' } } },
      'no personal GitHub token to answer with and GitHub App 7 cannot answer for you',
    ],
  ])('refuses without a user token (%j)', async (overrides, message) => {
    const failed = await personCredential(repo, sources(overrides)).catch((error) => error);
    expect(failed).toBeInstanceOf(CredentialError);
    expect(failed.message).toBe(message);
    expect(failed.fix).toContain('gh auth login');
  });

  it('is what the github provider offers as the person credential', () => {
    expect(githubProvider({ access: vi.fn() }).personCredential).toBe(personCredential);
  });
});
