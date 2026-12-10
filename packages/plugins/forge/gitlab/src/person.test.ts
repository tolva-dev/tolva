import type { CredentialSources } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { personCredential } from './person.ts';
import { gitlabProvider } from './provider.ts';

const repo = { owner: 'team', name: 'app', baseUrl: 'https://gitlab.example.com' };

function sources(given: Partial<CredentialSources>): CredentialSources {
  return {
    env: {},
    home: '/home/me',
    settings: undefined,
    readFile: async (path) =>
      path === '/home/me/.answer' ? 'mine\n' : Promise.reject(new Error('ENOENT')),
    run: async () => '',
    ...given,
  };
}

describe('personCredential', () => {
  it.each([
    [{ env: { GITLAB_ANSWER_TOKEN: 'env', GITLAB_TOKEN: 'bot' } }, 'env', 'GITLAB_ANSWER_TOKEN'],
    [{ settings: { token: 'bot', answerToken: 'cfg' } }, 'cfg', 'forges.gitlab.answerToken'],
    [{ settings: { answerTokenPath: '~/.answer' } }, 'mine', 'forges.gitlab.answerTokenPath'],
  ])(
    'answers with the answer token before the token tolva acts with',
    async (given, token, source) => {
      const credential = await personCredential(repo, sources(given));
      expect(await credential.token()).toBe(token);
      expect(credential.identity).toEqual({ kind: 'user', source });
      expect(credential.description).toBe(`GitLab answer token from ${source} on team/app`);
    },
  );

  it('answers with the token tolva acts with when no answer token is configured', async () => {
    const credential = await personCredential(repo, sources({ env: { GITLAB_TOKEN: 'own' } }));
    expect(await credential.token()).toBe('own');
    expect(credential.identity).toEqual({ kind: 'user', source: 'GITLAB_TOKEN' });
  });

  it('names an unreadable answer token file', async () => {
    const missing = sources({ settings: { answerTokenPath: '/nope' } });
    await expect(personCredential(repo, missing)).rejects.toThrow(
      'cannot read the GitLab answer token file /nope',
    );
  });

  it('is the provider’s person credential', () => {
    expect(gitlabProvider(['gitlab.com']).personCredential).toBe(personCredential);
  });
});
