import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { linkDependencies } from './dependencies.ts';
import { git } from './git.ts';

export interface WorktreeOptions {
  /** Links `root`'s installed dependencies in, for a work's worktree whose signals are measured. */
  dependencies?: boolean;
}

/** Runs `use` in a detached worktree of `revision`, removed afterwards. */
export async function withWorktree<T>(
  root: string,
  revision: string,
  use: (path: string) => Promise<T>,
  options: WorktreeOptions = {},
) {
  const path = join(await mkdtemp(join(tmpdir(), 'tolva-review-')), 'tree');
  await git(root, ['worktree', 'add', '--detach', '--quiet', path, revision]);
  if (options.dependencies) await linkDependencies(root, path);
  try {
    return await use(path);
  } finally {
    await git(root, ['worktree', 'remove', '--force', path]).catch(() =>
      rm(path, { recursive: true, force: true }),
    );
  }
}
