import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { git } from './git.ts';

/**
 * Beside each temporary worktree, the pid of the process using it: a sweep removes a worktree only
 * once that process is gone, never one a live run (a stuck item included) still works in.
 */
export const worktreeOwnerFile = 'owner.pid';

export async function withWorktree<T>(
  root: string,
  revision: string,
  use: (path: string) => Promise<T>,
) {
  const parent = await mkdtemp(join(tmpdir(), 'tolva-review-'));
  await writeFile(join(parent, worktreeOwnerFile), `${process.pid}\n`);
  const path = join(parent, 'tree');
  await git(root, ['worktree', 'add', '--detach', '--quiet', path, revision]);
  try {
    return await use(path);
  } finally {
    await git(root, ['worktree', 'remove', '--force', path]).catch(() => undefined);
    await rm(parent, { recursive: true, force: true });
  }
}
