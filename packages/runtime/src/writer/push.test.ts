import { execFileSync } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import { repositoryWithRemote, writeFiles } from '../git/git.fixtures.ts';
import { credentialEnv, gitPusher } from './push.ts';

async function branchWithCommit() {
  const repo = await repositoryWithRemote({ 'a.txt': 'one\n' });
  const before = repo.git('rev-parse', 'HEAD');
  await writeFiles(repo.root, { 'a.txt': 'two\n' });
  repo.git('commit', '-qam', 'two');
  const commit = repo.git('rev-parse', 'HEAD');
  return { ...repo, before, commit };
}

const target = { url: 'https://forge.test/o/r.git', username: 'bot', password: 'secret-token' };

describe('gitPusher', () => {
  it('pushes the commit when the branch is where the lease expects it', async () => {
    const { root, git, before, commit } = await branchWithCommit();
    expect(await gitPusher(root)({ branch: 'main', commit, lease: before })).toEqual({
      pushed: true,
    });
    expect(git('ls-remote', 'origin', 'refs/heads/main').split('\t')[0]).toBe(commit);
  });

  it('refuses to overwrite a branch that moved, and creates a branch only when absent', async () => {
    const { root, git, commit } = await branchWithCommit();
    const push = gitPusher(root);
    const moved = await push({ branch: 'main', commit, lease: 'f'.repeat(40) });
    expect(moved).toEqual({ pushed: false, reason: 'main moved since it was read' });
    expect(await push({ branch: 'fresh', commit, lease: null })).toEqual({ pushed: true });
    expect(git('ls-remote', 'origin', 'refs/heads/fresh').split('\t')[0]).toBe(commit);
  });

  it('pushes to the target URL with its credential in the environment only', async () => {
    const run = vi.fn(async () => '');
    await gitPusher('/work', run)({ branch: 'b', commit: 'c1', lease: null, target });
    const [, args, options] = run.mock.calls[0] as unknown as [string, string[], { env: object }];
    expect(args).toEqual([
      'push',
      '--quiet',
      '--force-with-lease=refs/heads/b:',
      target.url,
      'c1:refs/heads/b',
    ]);
    expect(args.join(' ')).not.toContain('secret-token');
    expect(options.env).toMatchObject({ TOLVA_PUSH_PASSWORD: 'secret-token' });
    expect(process.env.TOLVA_PUSH_PASSWORD).toBeUndefined();
  });

  it('passes push options to the forge', async () => {
    const run = vi.fn(async () => '');
    const request = { branch: 'b', commit: 'c1', lease: 'a0', target, options: ['ci.skip'] };
    await gitPusher('/work', run)(request);
    const [, args] = run.mock.calls[0] as unknown as [string, string[]];
    expect(args.slice(0, 4)).toEqual([
      'push',
      '--quiet',
      '--force-with-lease=refs/heads/b:a0',
      '--push-option=ci.skip',
    ]);
  });
});

describe('credentialEnv', () => {
  it('makes git answer a credential prompt with the target credential and no other helper', () => {
    const env = { ...process.env, ...credentialEnv(target, {}) };
    const filled = execFileSync('git', ['credential', 'fill'], {
      input: 'protocol=https\nhost=forge.test\n\n',
      env,
      encoding: 'utf8',
    });
    expect(filled).toContain('username=bot\npassword=secret-token\n');
  });

  it('keeps inherited config entries ahead of its own', () => {
    expect(credentialEnv(target, { GIT_CONFIG_COUNT: '1' })).toMatchObject({
      GIT_CONFIG_COUNT: '3',
      GIT_CONFIG_KEY_1: 'credential.helper',
      GIT_CONFIG_VALUE_1: '',
      GIT_CONFIG_KEY_2: 'credential.helper',
    });
  });
});
