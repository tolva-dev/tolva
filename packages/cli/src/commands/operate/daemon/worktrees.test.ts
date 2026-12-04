import { mkdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { startTimeOf } from '../../../runtime/locks/owner.ts';
import { removeStaleWorktrees, staleWorktrees } from './worktrees.ts';
import { temporaryDirectory } from '../../../runtime/temporary.fixtures.ts';

const listing = [
  'worktree /cache/o/r\nHEAD abc\nbranch refs/heads/main',
  'worktree /tmp/run-1/review-a1/tree\nHEAD abc\ndetached',
  'worktree /tmp/run-1/review-b2/tree\nHEAD abc\ndetached\nlocked by the owner',
  'worktree /home/me/scratch\nHEAD abc\ndetached',
  'worktree /gone/tree\nHEAD abc\ndetached\nprunable gitdir file points to non-existent location',
  'worktree /tmp/other-x/tree\nHEAD abc\ndetached',
  'worktree /tmp/run-2/review-live/tree\nHEAD abc\ndetached',
].join('\n\n');

describe('staleWorktrees', () => {
  it("keeps the clone, locked trees, live runs' trees, and checkouts that are not tolva's", () => {
    const alive = (path: string) => path.includes('live');
    expect(staleWorktrees(`${listing}\n`, '/tmp', alive)).toEqual([
      '/tmp/run-1/review-a1/tree',
      '/gone/tree',
    ]);
  });

  it('finds nothing in a clone without worktrees', () => {
    const clone = 'worktree /cache/o/r\nHEAD abc\nbranch refs/heads/main\n';
    expect(staleWorktrees(clone, '/tmp', () => false)).toEqual([]);
  });
});

describe('removeStaleWorktrees', () => {
  it('removes orphans of dead or unknown owners and keeps a live owner’s worktree', async () => {
    const { root, git } = await repositoryWithRemote({ 'a.txt': 'a' });
    const temp = await temporaryDirectory('worktrees-test-');
    const tree = async (name: string, pid?: number) => {
      const parent = join(temp, 'run-1', name);
      await mkdir(parent, { recursive: true });
      if (pid !== undefined) await writeFile(join(parent, 'owner.pid'), `${pid}\n`);
      git('worktree', 'add', '--detach', '-q', join(parent, 'tree'), 'HEAD');
      return join(parent, 'tree');
    };
    const live = await tree('tolva-live', 100);
    const dead = await tree('tolva-dead', 200);
    const unmarked = await tree('tolva-unmarked');
    const removed = await removeStaleWorktrees(root, temp, (pid) => pid === 100);
    expect(removed.toSorted()).toEqual([dead, unmarked].toSorted());
    expect(git('worktree', 'list')).toContain(live);
    await expect(stat(join(temp, 'run-1', 'tolva-dead'))).rejects.toThrow();
    expect((await stat(live)).isDirectory()).toBe(true);
  });

  it('removes the worktree of a reused pid, judged by the start time its marker records', async () => {
    const { root, git } = await repositoryWithRemote({ 'a.txt': 'a' });
    const temp = await temporaryDirectory('worktrees-test-');
    const parent = join(temp, 'run-1', 'tolva-reused');
    await mkdir(parent, { recursive: true });
    const owner = { pid: process.ppid, start: 'a process before this one' };
    await writeFile(join(parent, 'owner.pid'), JSON.stringify(owner));
    git('worktree', 'add', '--detach', '-q', join(parent, 'tree'), 'HEAD');
    const removed = await removeStaleWorktrees(root, temp);
    expect(removed).toEqual(startTimeOf(process.ppid) === null ? [] : [join(parent, 'tree')]);
  });
});
