import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { IsTestFile } from '@tolva/core';
import { git } from '../../git/git.ts';

/**
 * The worktrees of one step's attempts: the first works in the work's own worktree, every other
 * one in a detached worktree of the base made when it starts. `adopt` makes the kept attempt's
 * changes the work's own; `dispose` removes the extra worktrees.
 */
export interface AttemptTrees {
  path(index: number): Promise<string>;
  adopt(index: number): Promise<void>;
  dispose(): Promise<void>;
}

export function attemptTrees(main: string, base: string): AttemptTrees {
  const extra = new Map<number, string>();
  const path = async (index: number) => {
    if (index === 0) return main;
    const known = extra.get(index);
    if (known) return known;
    const tree = join(await mkdtemp(join(tmpdir(), 'tolva-attempt-')), 'tree');
    await git(main, ['worktree', 'add', '--detach', '--quiet', tree, base]);
    extra.set(index, tree);
    return tree;
  };
  return {
    path,
    adopt: async (index) => (index === 0 ? undefined : adopt(main, await path(index), base)),
    dispose: async () => {
      await Promise.all([...extra.values()].map((tree) => remove(main, tree)));
      extra.clear();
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

async function adopt(main: string, tree: string, base: string): Promise<void> {
  await git(tree, ['add', '--all']);
  const patch = await git(tree, ['diff', '--cached', '--binary', base]);
  await git(main, ['reset', '--quiet', '--hard', base]);
  await git(main, ['clean', '-fdq']);
  if (patch.trim() !== '') await git(main, ['apply', '--binary', '-'], { input: patch });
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
