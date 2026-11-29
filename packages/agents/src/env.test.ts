import { describe, expect, it, vi } from 'vitest';
import { claudeAgent, codexAgent } from './agent.ts';
import { agentEnv } from './env.ts';
import { runProcess, type RunProcess } from './process.ts';

const allowed = {
  PATH: '/usr/bin',
  HOME: '/home/me',
  LANG: 'en_US.UTF-8',
  LC_ALL: 'C',
  XDG_CONFIG_HOME: '/home/me/.config',
  HTTPS_PROXY: 'http://proxy:3128',
  ANTHROPIC_API_KEY: 'sk-ant',
  CLAUDE_CONFIG_DIR: '/home/me/.claude',
  OPENAI_API_KEY: 'sk-openai',
  CODEX_HOME: '/home/me/.codex',
};

const parent = {
  ...allowed,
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

const success = { stdout: '{"type":"turn.completed"}', stderr: '', exitCode: 0, timedOut: false };

describe('agentEnv', () => {
  it('keeps what agents need to start and log in, and drops forge credentials and secrets', () => {
    expect(agentEnv(parent)).toEqual(allowed);
  });

  it('passes variables the owner names, but never forge credentials', () => {
    const env = agentEnv(parent, ['AWS_SECRET_ACCESS_KEY', 'GH_TOKEN', 'TOLVA_APP_ID', 'UNSET']);
    expect(env).toEqual({ ...allowed, AWS_SECRET_ACCESS_KEY: 'aws' });
  });
});

describe('agent environment', () => {
  it('hands each agent exactly the environment it was given', async () => {
    const run = vi.fn<RunProcess>(async () => success);
    const env = agentEnv(parent);
    await claudeAgent(run, env).run({ cwd: '/w', prompt: 'p' });
    await codexAgent(run, env).run({ cwd: '/w', prompt: 'p' });
    expect(run.mock.calls.map(([input]) => input.env)).toEqual([allowed, allowed]);
  });

  it('builds the default environment from the process without forge tokens', async () => {
    vi.stubEnv('GH_TOKEN', 'gh');
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-ant');
    const run = vi.fn<RunProcess>(async () => success);
    await codexAgent(run).run({ cwd: '/w', prompt: 'p' });
    vi.unstubAllEnvs();
    const env = run.mock.calls[0]?.[0].env;
    expect(env).toMatchObject({ ANTHROPIC_API_KEY: 'sk-ant' });
    expect(env).not.toHaveProperty('GH_TOKEN');
  });

  it('spawns the child with nothing but that environment', async () => {
    const printed = await runProcess({
      command: process.execPath,
      args: ['-e', 'process.stdout.write(JSON.stringify(process.env))'],
      cwd: '.',
      stdin: '',
      timeoutMs: 5000,
      env: { TOLVA_TEST_ONLY: 'yes' },
    });
    const env: unknown = JSON.parse(printed.stdout);
    expect(env).toMatchObject({ TOLVA_TEST_ONLY: 'yes' });
    expect(env).not.toHaveProperty('PATH');
  });
});
