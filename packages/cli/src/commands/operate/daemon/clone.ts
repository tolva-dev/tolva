import { mkdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { git } from '../../../runtime/git/git.ts';
import { clonesPath } from '../../../runtime/storage/stores.ts';
import { removeStaleWorktrees } from './worktrees.ts';

export const cloneRoot = clonesPath;

export async function ensureClone(root: string, slug: string, url: string): Promise<string> {
  const path = join(root, slug);
  const exists = await stat(join(path, '.git')).then(
    () => true,
    () => false,
  );
  if (!exists) {
    await mkdir(dirname(path), { recursive: true });
    await git(dirname(path), ['clone', '--quiet', url, path]);
  }
  await removeStaleWorktrees(path);
  await git(path, ['fetch', '--quiet', 'origin']);
  await git(path, ['reset', '--quiet', '--hard', 'origin/HEAD']);
  return path;
}

/** The commit the refreshed clone is at: its default branch head. */
export async function cloneHead(path: string): Promise<string> {
  return (await git(path, ['rev-parse', 'HEAD'])).trim();
}
