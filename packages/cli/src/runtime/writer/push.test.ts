import { describe, expect, it } from 'vitest';
import { repositoryWithRemote, writeFiles } from '../git/git.fixtures.ts';
import { gitPusher } from './push.ts';

async function branchWithCommit() {
  const repo = await repositoryWithRemote({ 'a.txt': 'one\n' });
  const before = repo.git('rev-parse', 'HEAD');
  await writeFiles(repo.root, { 'a.txt': 'two\n' });
  repo.git('commit', '-qam', 'two');
  const commit = repo.git('rev-parse', 'HEAD');
  return { ...repo, before, commit };
}

describe('gitPusher', () => {
  it('pushes the commit when the branch is where the lease expects it', async () => {
    const { root, git, before, commit } = await branchWithCommit();
    expect(await gitPusher(root)('main', commit, before)).toEqual({ pushed: true });
    expect(git('ls-remote', 'origin', 'refs/heads/main').split('\t')[0]).toBe(commit);
  });

  it('refuses to overwrite a branch that moved, and creates a branch only when absent', async () => {
    const { root, git, commit } = await branchWithCommit();
    const moved = await gitPusher(root)('main', commit, 'f'.repeat(40));
    expect(moved).toEqual({ pushed: false, reason: 'main moved since it was read' });
    expect(await gitPusher(root)('fresh', commit, null)).toEqual({ pushed: true });
    expect(git('ls-remote', 'origin', 'refs/heads/fresh').split('\t')[0]).toBe(commit);
  });
});
