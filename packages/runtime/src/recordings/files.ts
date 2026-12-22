import { copyFile, lstat, mkdir, realpath } from 'node:fs/promises';
import { basename, join, relative, sep } from 'node:path';
import { isInsidePath } from '@tolva/core';

/** The largest declared file a recording copies. */
export const maxFileBytes = 5 * 1024 * 1024;

/** A declared file, kept or left out with why. */
export interface CopiedFile {
  path: string;
  kept?: string;
  skipped?: string;
}

/**
 * Copies each declared file the run left in the worktree into `dest`. Only a regular file whose
 * real path is inside the worktree, up to the size cap, is copied: the head's code wrote it, so a
 * link pointing elsewhere on the machine is refused.
 */
export async function copyDeclared(
  tree: string,
  paths: readonly string[],
  dest: string,
): Promise<CopiedFile[]> {
  if (paths.length === 0) return [];
  await mkdir(dest, { recursive: true, mode: 0o700 });
  const root = await realpath(tree);
  return Promise.all(
    paths.map((path, index) => copyOne(root, path, join(dest, named(path, index)))),
  );
}

async function copyOne(root: string, path: string, to: string): Promise<CopiedFile> {
  const skipped = await whySkipped(root, path);
  if (skipped) return { path, skipped };
  await copyFile(join(root, path), to);
  return { path, kept: `files/${basename(to)}` };
}

async function whySkipped(root: string, path: string): Promise<string | undefined> {
  if (!isInsidePath(path)) return 'outside the worktree';
  const stat = await lstat(join(root, path)).catch(() => undefined);
  if (!stat) return 'not written';
  if (!stat.isFile()) return 'not a regular file';
  if (stat.size > maxFileBytes) return `larger than ${maxFileBytes} bytes`;
  const real = await realpath(join(root, path));
  return relative(root, real).split(sep).includes('..') ? 'outside the worktree' : undefined;
}

function named(path: string, index: number): string {
  return `${index + 1}-${basename(path).replace(/[^A-Za-z0-9._-]/g, '_')}`;
}
