import { readFile, stat, writeFile } from 'node:fs/promises';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gitIn, writeFiles } from '../../git/git.fixtures.ts';
import { attemptTrees, productDiffLines } from './worktrees.ts';

async function work(files: Record<string, string> = {}) {
  const root = await mkdtemp(join(tmpdir(), 'tolva-attempts-'));
  const git = gitIn(root);
  git('init', '-q', '-b', 'main');
  await writeFiles(root, { 'code.txt': 'a\nb\n', ...files });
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

  it("links the work's installed dependencies into each attempt and leaves them out of the edits", async () => {
    const { root, base } = await work({ '.gitignore': 'node_modules/\n' });
    await writeFiles(root, { 'node_modules/dep/index.js': 'dep\n' });
    const trees = await attemptTrees(root, base);
    const tree = await trees.path(0);
    expect(await readFile(join(tree, 'node_modules/dep/index.js'), 'utf8')).toBe('dep\n');
    await trees.adopt(0);
    await trees.dispose();
    expect(gitIn(root)('status', '--porcelain')).toBe('');
    expect(await readFile(join(root, 'node_modules/dep/index.js'), 'utf8')).toBe('dep\n');
  });
});

describe('productDiffLines', () => {
  it('counts changed and new product lines, leaving tests out', async () => {
    const { root, base } = await work();
    await writeFiles(root, { 'code.txt': 'a\nc\n', 'new.txt': 'x\ny\n', 'a.test': '1\n2\n3\n' });
    expect(await productDiffLines(root, base, isTest)).toBe(4);
  });
});
