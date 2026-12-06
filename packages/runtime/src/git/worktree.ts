import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { git } from './git.ts';
import { recordOwner } from '../locks/owner.ts';
import { tempDir } from '../storage/temp.ts';

/**
 * Beside each temporary worktree, the pid and start time of the process using it: a sweep removes a
 * worktree only once that process is gone, never one a live run (a stuck item included) works in.
 */
export const worktreeOwnerFile = 'owner.pid';

export async function withWorktree<T>(
  root: string,
  revision: string,
  use: (path: string) => Promise<T>,
) {
  const parent = await tempDir('review-');
  await recordOwner(parent, worktreeOwnerFile);
  const path = join(parent, 'tree');
  await git(root, ['worktree', 'add', '--detach', '--quiet', path, revision]);
  try {
    return await use(path);
  } finally {
    await git(root, ['worktree', 'remove', '--force', path]).catch(() => undefined);
    await rm(parent, { recursive: true, force: true });
  }
}
