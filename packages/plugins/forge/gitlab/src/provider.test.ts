import { describe, expect, it } from 'vitest';
import { gitlabCredential } from './identity.ts';
import { gitlabProvider } from './provider.ts';

describe('gitlabProvider', () => {
  const provider = gitlabProvider(['gitlab.com', 'code.example.com']);
  const sources = {
    env: { GITLAB_TOKEN: 't' },
    home: '/h',
    readFile: async () => '',
    run: async () => '',
  };

  it('opens a self-managed project at the remote instance, or the configured address', async () => {
    const repo = provider.matches('git@code.example.com:team/app.git');
    expect(repo).toMatchObject({ owner: 'team', name: 'app' });
    if (!repo) return;
    const plain = provider.open(
      repo,
      await gitlabCredential(repo, { ...sources, settings: undefined }),
    );
    expect(plain.web.commit).toBe('https://code.example.com/team/app/-/commit/{sha}');
    const settings = { url: 'https://code.example.com:8443' };
    const configured = provider.open(repo, await gitlabCredential(repo, { ...sources, settings }));
    expect(configured.web.commit).toBe('https://code.example.com:8443/team/app/-/commit/{sha}');
  });

  it('links a project at its remote instance with no credential', () => {
    const repo = provider.matches('git@code.example.com:team/app.git');
    expect(repo && provider.site?.(repo).web.issue).toBe(
      'https://code.example.com/team/app/-/issues/{number}',
    );
  });

  it('keeps GitLab variables out of agent environments', () => {
    expect(provider.credentialEnvPrefixes).toContain('GITLAB_');
  });
});
