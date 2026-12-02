import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { IsTestFile } from '@tolva/core';
import { linkDependencies } from '../../git/dependencies.ts';
import { git } from '../../git/git.ts';

/**
 * The worktrees of one step's attempts, each a detached worktree of the base with the work's
 * changes so far (earlier steps' edits) applied and the work's installed dependencies linked. `adopt` makes the kept attempt's tree the work's;
 * `dispose` removes them all.
 */
export interface AttemptTrees {
  path(index: number): Promise<string>;
  adopt(index: number): Promise<void>;
  dispose(): Promise<void>;
}

export async function attemptTrees(main: string, base: string): Promise<AttemptTrees> {
  const seed = await changesOf(main, base);
  const trees = new Map<number, string>();
  const path = async (index: number) => {
    const known = trees.get(index);
    if (known) return known;
    const tree = join(await mkdtemp(join(tmpdir(), 'tolva-attempt-')), 'tree');
    await git(main, ['worktree', 'add', '--detach', '--quiet', tree, base]);
    await linkDependencies(main, tree);
    await applyTo(tree, seed);
    trees.set(index, tree);
    return tree;
  };
  return {
    path,
    adopt: async (index) => replaceWith(main, base, await changesOf(await path(index), base)),
    dispose: async () => {
      await Promise.all([...trees.values()].map((tree) => remove(main, tree)));
      trees.clear();
    },
  };
}

/** Product lines an attempt changed since the base, test files left out, new files included. */
export async function productDiffLines(path: string, base: string, isTest: IsTestFile) {
  const numstat = await git(path, ['diff', '--numstat', base]);
  const tracked = numstat
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split('\t'))
    .filter(([, , file]) => file !== undefined && !isTest(file))
    .map(([added, removed]) => (Number(added) || 0) + (Number(removed) || 0));
  const untracked = (await git(path, ['ls-files', '--others', '--exclude-standard']))
    .split('\n')
    .filter((file) => file !== '' && !isTest(file));
  const created = await Promise.all(untracked.map((file) => linesOf(join(path, file))));
  return [...tracked, ...created].reduce((sum, lines) => sum + lines, 0);
}

/** Every change in the worktree since the base, new files included, read through a scratch index. */
async function changesOf(path: string, base: string): Promise<string> {
  const index = join(await mkdtemp(join(tmpdir(), 'tolva-index-')), 'index');
  const env = { GIT_INDEX_FILE: index };
  await git(path, ['add', '--all'], { env });
  const patch = await git(path, ['diff', '--cached', '--binary', base], { env });
  await rm(dirname(index), { recursive: true, force: true });
  return patch;
}

async function replaceWith(main: string, base: string, patch: string): Promise<void> {
  await git(main, ['reset', '--quiet', '--hard', base]);
  await git(main, ['clean', '-fdq']);
  await applyTo(main, patch);
}

async function applyTo(path: string, patch: string): Promise<void> {
  if (patch.trim() !== '') await git(path, ['apply', '--binary', '-'], { input: patch });
}

async function remove(main: string, tree: string): Promise<void> {
  await git(main, ['worktree', 'remove', '--force', tree]).catch(() =>
    rm(tree, { recursive: true, force: true }),
  );
}

async function linesOf(file: string): Promise<number> {
  const text = await readFile(file, 'utf8').catch(() => '');
  return text === '' ? 0 : text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
}
