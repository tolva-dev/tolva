import type { Dirent } from 'node:fs';
import { mkdir, readdir, readlink, symlink } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { git } from './git.ts';

/**
 * Gives a worktree the installed dependencies of the checkout it was made from, so checks resolve
 * packages without an install and nothing is run. Each ignored `node_modules` of the checkout
 * becomes a real directory in the worktree (still ignored, never committed) of links into the
 * checkout's; a link the checkout holds (a workspace package) is copied as it is, so it resolves
 * inside the worktree. Best effort: a worktree already holding one, or a failure, links nothing.
 */
export async function linkDependencies(checkout: string, tree: string): Promise<void> {
  await linkAll(checkout, tree).catch(() => undefined);
}

async function linkAll(checkout: string, tree: string): Promise<void> {
  const top = (await git(checkout, ['rev-parse', '--show-toplevel'])).trim();
  const dirs = await installedDirs(top);
  await Promise.all(dirs.map((dir) => linkDir(join(top, dir), join(tree, dir))));
}

async function installedDirs(checkout: string): Promise<string[]> {
  const args = ['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory'];
  return (await git(checkout, args))
    .split('\0')
    .map((path) => path.replace(/\/$/, ''))
    .filter((path) => basename(path) === 'node_modules');
}

async function linkDir(from: string, to: string): Promise<void> {
  const made = await mkdir(to).then(
    () => true,
    () => false,
  );
  if (!made) return;
  const entries = await readdir(from, { withFileTypes: true });
  await Promise.all(entries.map((entry) => linkEntry(entry, from, to)));
}

async function linkEntry(entry: Dirent, from: string, to: string): Promise<void> {
  const source = join(from, entry.name);
  const target = join(to, entry.name);
  if (entry.isSymbolicLink()) return symlink(await readlink(source), target);
  if (entry.isDirectory() && entry.name.startsWith('@')) return linkDir(source, target);
  return symlink(source, target);
}
