import type { Dirent } from 'node:fs';
import { mkdir, readdir, readlink, rm, symlink } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { git } from './git.ts';

/**
 * Runs `use` (one of tolva's own measurements, never an agent) with the installed dependencies of
 * `checkout` linked into the worktree `tree`, and unlinks them afterwards, so checks resolve
 * packages without an install and no agent ever sees links into the checkout. Each ignored
 * `node_modules` of the checkout becomes a real directory in the tree (still ignored) of links
 * into the checkout's; a link the checkout holds (a workspace package) is copied as it is, so it
 * resolves inside the tree. Best effort: a tree already holding one, or a failure, links nothing.
 */
export async function withDependencies<T>(
  checkout: string,
  tree: string,
  use: () => Promise<T>,
): Promise<T> {
  const made: string[] = [];
  try {
    await linkAll(checkout, tree, made).catch(() => undefined);
    return await use();
  } finally {
    await Promise.all(made.map((dir) => rm(dir, { recursive: true, force: true })));
  }
}

async function linkAll(checkout: string, tree: string, made: string[]): Promise<void> {
  const top = (await git(checkout, ['rev-parse', '--show-toplevel'])).trim();
  const dirs = await installedDirs(top);
  await Promise.all(dirs.map((dir) => linkDir(join(top, dir), join(tree, dir), made)));
}

async function installedDirs(checkout: string): Promise<string[]> {
  const args = ['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory'];
  return (await git(checkout, args))
    .split('\0')
    .map((path) => path.replace(/\/$/, ''))
    .filter((path) => basename(path) === 'node_modules');
}

/** Links a `node_modules` it makes, noted in `made`; one already there, or a missing parent, is left alone. */
async function linkDir(from: string, to: string, made: string[]): Promise<void> {
  const created = await mkdir(to).then(
    () => made.push(to),
    () => 0,
  );
  if (!created) return;
  await linkEntries(from, to);
}

async function linkEntries(from: string, to: string): Promise<void> {
  const entries = await readdir(from, { withFileTypes: true });
  await Promise.all(entries.map((entry) => linkEntry(entry, from, to)));
}

async function linkEntry(entry: Dirent, from: string, to: string): Promise<void> {
  const source = join(from, entry.name);
  const target = join(to, entry.name);
  if (entry.isSymbolicLink()) return symlink(await readlink(source), target);
  if (entry.isDirectory() && entry.name.startsWith('@')) {
    await mkdir(target);
    return linkEntries(source, target);
  }
  return symlink(source, target);
}
