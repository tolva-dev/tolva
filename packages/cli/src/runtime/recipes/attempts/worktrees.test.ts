import { readFile, stat, writeFile } from 'node:fs/promises';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gitIn, writeFiles } from '../../git/git.fixtures.ts';
import { attemptTrees, productDiffLines } from './worktrees.ts';

async function work() {
  const root = await mkdtemp(join(tmpdir(), 'tolva-attempts-'));
  const git = gitIn(root);
  git('init', '-q', '-b', 'main');
  await writeFiles(root, { 'code.txt': 'a\nb\n' });
  git('add', '.');
  git('commit', '-qm', 'base');
  return { root, base: git('rev-parse', 'HEAD') };
}

const isTest = (path: string) => path.endsWith('.test');

describe('attemptTrees', () => {
  it('gives each attempt a worktree with the work so far, and adopts the kept one', async () => {
    const { root, base } = await work();
    await writeFiles(root, { 'repro.test': 'red\n' });
    const trees = await attemptTrees(root, base);
    const [first, second] = [await trees.path(0), await trees.path(1)];
    expect(new Set([root, first, second]).size).toBe(3);
    expect(await trees.path(1)).toBe(second);
    expect(await readFile(join(second, 'repro.test'), 'utf8')).toBe('red\n');
    await writeFile(join(first, 'code.txt'), 'first\n');
    await writeFiles(second, { 'code.txt': 'second\n', 'new.txt': 'n\n' });
    await trees.adopt(1);
    expect(await readFile(join(root, 'code.txt'), 'utf8')).toBe('second\n');
    expect(await readFile(join(root, 'new.txt'), 'utf8')).toBe('n\n');
    expect(await readFile(join(root, 'repro.test'), 'utf8')).toBe('red\n');
    await trees.dispose();
    await expect(stat(second)).rejects.toThrow();
  });
});

describe('productDiffLines', () => {
  it('counts changed and new product lines, leaving tests out', async () => {
    const { root, base } = await work();
    await writeFiles(root, { 'code.txt': 'a\nc\n', 'new.txt': 'x\ny\n', 'a.test': '1\n2\n3\n' });
    expect(await productDiffLines(root, base, isTest)).toBe(4);
  });
});
