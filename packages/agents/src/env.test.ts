import { describe, expect, it } from 'vitest';
import { agentEnv } from './env.ts';

const allowed = {
  PATH: '/usr/bin',
  HOME: '/home/me',
  LANG: 'en_US.UTF-8',
  LC_ALL: 'C',
  XDG_CONFIG_HOME: '/home/me/.config',
  HTTPS_PROXY: 'http://proxy:3128',
};

const auth = { ANTHROPIC_API_KEY: 'sk-ant', CLAUDE_CONFIG_DIR: '/home/me/.claude' };

const parent = {
  ...allowed,
  ...auth,
  OPENAI_API_KEY: 'sk-openai',
  GH_TOKEN: 'gh',
  GITHUB_TOKEN: 'github',
  GH_ENTERPRISE_TOKEN: 'ghe',
  GITHUB_APP_PRIVATE_KEY: 'pem',
  TOLVA_APP_ID: '1',
  TOLVA_APP_PRIVATE_KEY_PATH: '/keys/app.pem',
  GIT_ASKPASS: '/usr/bin/askpass',
  SSH_AUTH_SOCK: '/tmp/agent.sock',
  NPM_TOKEN: 'npm',
  AWS_SECRET_ACCESS_KEY: 'aws',
  XDG_SECRET_KEY: 'odd',
  UNSET: undefined,
};

describe('agentEnv', () => {
  it('keeps what agents need to start, and drops forge credentials and secrets', () => {
    expect(agentEnv(parent)).toEqual(allowed);
  });

  it("keeps the runner's own login prefixes, but never forge credentials", () => {
    expect(agentEnv(parent, [], ['ANTHROPIC_', 'CLAUDE_', 'GH_'])).toEqual({ ...allowed, ...auth });
  });

  it('passes variables the owner names, but never forge credentials', () => {
    const env = agentEnv(parent, ['AWS_SECRET_ACCESS_KEY', 'GH_TOKEN', 'TOLVA_APP_ID', 'UNSET']);
    expect(env).toEqual({ ...allowed, AWS_SECRET_ACCESS_KEY: 'aws' });
  });

  it('drops the credential prefixes the loaded forges declare, even when named or owned', () => {
    const forgeEnv = { ...parent, FORGE_TOKEN: 'forge', forge_host: 'h' };
    const env = agentEnv(
      forgeEnv,
      ['FORGE_TOKEN'],
      ['ANTHROPIC_', 'CLAUDE_', 'FORGE_'],
      ['FORGE_'],
    );
    expect(env).toEqual({ ...allowed, ...auth });
  });

  it.each([
    ['GH_TOKEN'],
    ['GITHUB_TOKEN'],
    ['GITLAB_TOKEN'],
    ['GIT_ASKPASS'],
    ['TOLVA_APP_ID'],
    ['gh_token'],
    ['SSH_AUTH_SOCK'],
  ])('always drops %s, whatever the forges declare', (name) => {
    const env = agentEnv({ [name]: 'x' }, [name], [name.slice(0, 3)], []);
    expect(env).toEqual({});
  });
});
