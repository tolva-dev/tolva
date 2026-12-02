import { mkdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { git } from '../../../runtime/git/git.ts';

export function cloneRoot(env: Record<string, string | undefined>, home: string): string {
  return join(env.XDG_CACHE_HOME ?? join(home, '.cache'), 'tolva', 'clones');
}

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

/** Worktrees left by a run that was killed; the next pass starts from the forge's state instead. */
async function removeStaleWorktrees(path: string) {
  const listing = await git(path, ['worktree', 'list', '--porcelain']);
  const extra = listing
    .split('\n')
    .filter((line) => line.startsWith('worktree '))
    .map((line) => line.slice('worktree '.length))
    .slice(1);
  await Promise.all(
    extra.map((tree) => git(path, ['worktree', 'remove', '--force', tree]).catch(() => undefined)),
  );
  await git(path, ['worktree', 'prune']);
}
