import { copyFile, mkdtemp, rm, stat, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { git } from './git.ts';

/** A git tree: its hash names the content, and it can be written out to a directory. */
export interface GitTree {
  hash(): Promise<string>;
  checkout(dir: string): Promise<void>;
  /** The repository the tree is in, for tools that read its history. */
  repository: string;
  /** The commit: the revision's, or HEAD's for the working tree. */
  commit(): Promise<string>;
}

/** The tree of a revision, or of the working tree at `root` (untracked files included) without one. */
export function gitTree(root: string, revision?: string): GitTree {
  let hash: Promise<string> | undefined;
  let commit: Promise<string> | undefined;
  const tree = () => (hash ??= revision ? revisionTree(root, revision) : workingTree(root));
  return {
    hash: tree,
    checkout: async (dir) => checkoutTree(root, await tree(), dir),
    repository: root,
    commit: () => (commit ??= commitOf(root, revision ?? 'HEAD')),
  };
}

async function commitOf(root: string, revision: string): Promise<string> {
  return (await git(root, ['rev-parse', '--verify', `${revision}^{commit}`])).trim();
}

async function revisionTree(root: string, revision: string): Promise<string> {
  return (await git(root, ['rev-parse', '--verify', `${revision}^{tree}`])).trim();
}

/** Writes the working tree as a tree object through a scratch index; the real index is untouched. */
async function workingTree(root: string): Promise<string> {
  return withIndex(root, async (env) => {
    await git(root, ['add', '--all'], { env });
    return (await git(root, ['write-tree'], { env })).trim();
  });
}

async function checkoutTree(root: string, tree: string, dir: string): Promise<void> {
  await withIndex(root, async (env) => {
    await git(root, ['read-tree', tree], { env });
    await git(root, ['checkout-index', '--all', `--prefix=${join(dir, '/')}`], { env });
  });
}

async function withIndex<T>(root: string, use: (env: Record<string, string>) => Promise<T>) {
  const scratch = await mkdtemp(join(tmpdir(), 'tolva-index-'));
  const index = join(scratch, 'index');
  const real = resolve(root, (await git(root, ['rev-parse', '--git-path', 'index'])).trim());
  await copyIndex(real, index).catch(() => undefined);
  try {
    return await use({ GIT_INDEX_FILE: index });
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

/** Keeps the index mtime so git still rehashes racily clean entries (written in the index's second). */
async function copyIndex(from: string, to: string): Promise<void> {
  const { atime, mtime } = await stat(from);
  await copyFile(from, to);
  await utimes(to, atime, mtime);
}
