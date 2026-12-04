import { mkdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { withCloneLock } from '../../../runtime/git/fetch.ts';
import { git } from '../../../runtime/git/git.ts';
import { recordOwner } from '../../../runtime/locks/owner.ts';
import { clonesPath } from '../../../runtime/storage/stores.ts';
import { removeStaleWorktrees } from './worktrees.ts';

export const cloneRoot = clonesPath;

/** In each clone's git directory, the daemon using it, so a prune never removes it from under it. */
export const cloneOwnerFile = 'tolva-owner.json';

/**
 * Clones the repository once, then refreshes it: one fetch of every branch per pass, under the
 * clone's ref lock so it never races the fetches of the commands running in it.
 */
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
  await recordOwner(join(path, '.git'), cloneOwnerFile);
  await removeStaleWorktrees(path);
  await withCloneLock(path, async () => {
    await git(path, ['fetch', '--quiet', '--prune', 'origin']);
    await git(path, ['reset', '--quiet', '--hard', 'origin/HEAD']);
  });
  return path;
}

/** The commit the refreshed clone is at: its default branch head. */
export async function cloneHead(path: string): Promise<string> {
  return (await git(path, ['rev-parse', 'HEAD'])).trim();
}
