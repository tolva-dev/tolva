import { readFile, readdir, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { repositoryWithRemote } from './git.fixtures.ts';
import { gitTree } from './tree.ts';
import { temporaryDirectory } from '../temporary.fixtures.ts';

describe('gitTree', () => {
  it('hashes a revision and writes it out', async () => {
    const { root, git } = await repositoryWithRemote({ 'a.py': 'x = 1\n' });
    const tree = gitTree(root, 'HEAD');
    expect(await tree.hash()).toBe(git('rev-parse', 'HEAD^{tree}'));
    const dir = await temporaryDirectory('tolva-out-');
    await tree.checkout(dir);
    expect(await readFile(join(dir, 'a.py'), 'utf8')).toBe('x = 1\n');
  });

  it('hashes the working tree with untracked files, leaving the index alone', async () => {
    const { root, git } = await repositoryWithRemote({ 'a.py': 'x = 1\n' });
    await writeFile(join(root, 'a.py'), 'x = 2\n');
    await writeFile(join(root, 'new.py'), 'y = 1\n');
    const tree = gitTree(root);
    expect(await tree.hash()).not.toBe(git('rev-parse', 'HEAD^{tree}'));
    expect(git('status', '--porcelain')).toBe('M a.py\n?? new.py');
    const dir = await temporaryDirectory('tolva-out-');
    await tree.checkout(dir);
    expect((await readdir(dir)).toSorted()).toEqual(['a.py', 'new.py']);
    expect(await readFile(join(dir, 'a.py'), 'utf8')).toBe('x = 2\n');
  });

  it('names the commit of the revision, or HEAD for the working tree, and the repository', async () => {
    const { root, git } = await repositoryWithRemote({ 'a.py': 'x = 1\n' });
    await writeFile(join(root, 'a.py'), 'x = 2\n');
    expect(await gitTree(root, 'HEAD').commit()).toBe(git('rev-parse', 'HEAD'));
    expect(await gitTree(root).commit()).toBe(git('rev-parse', 'HEAD'));
    expect(gitTree(root).repository).toBe(root);
  });

  it('rehashes a racily clean file rewritten with the same size and mtime', async () => {
    const { root, git } = await repositoryWithRemote({ 'a.py': 'x = 1\n' });
    const racy = new Date('2020-01-01T00:00:00Z');
    git('config', 'core.trustctime', 'false');
    await utimes(join(root, 'a.py'), racy, racy);
    git('add', 'a.py');
    await utimes(join(root, '.git', 'index'), racy, racy);
    await writeFile(join(root, 'a.py'), 'x = 2\n');
    await utimes(join(root, 'a.py'), racy, racy);
    const dir = await temporaryDirectory('tolva-out-');
    await gitTree(root).checkout(dir);
    expect(await readFile(join(dir, 'a.py'), 'utf8')).toBe('x = 2\n');
  });
});
