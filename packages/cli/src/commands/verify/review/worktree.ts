import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { git } from '../../../git.ts';

export async function withWorktree<T>(
  root: string,
  revision: string,
  use: (path: string) => Promise<T>,
) {
  const path = join(await mkdtemp(join(tmpdir(), 'tolva-review-')), 'tree');
  await git(root, ['worktree', 'add', '--detach', '--quiet', path, revision]);
  try {
    return await use(path);
  } finally {
    await git(root, ['worktree', 'remove', '--force', path]).catch(() =>
      rm(path, { recursive: true, force: true }),
    );
  }
}
