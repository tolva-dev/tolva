import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { git } from '../../../runtime/git/git.ts';

/** One entry of `git worktree list --porcelain`. */
interface Listed {
  path: string;
  locked: boolean;
  prunable: boolean;
}

/**
 * Pure: the worktrees a killed or stuck run left behind in a clone: tolva's own temporary checkouts
 * (`<tmp>/tolva-*`) and entries whose directory is gone. The clone itself, locked worktrees, and any
 * other checkout are kept.
 */
export function staleWorktrees(listing: string, temp: string): string[] {
  return listed(listing)
    .slice(1)
    .filter((tree) => !tree.locked && (tree.prunable || ownedBy(tree.path, temp)))
    .map((tree) => tree.path);
}

/** Removes the stale worktrees of a clone and their temporary directories; returns them. */
export async function removeStaleWorktrees(path: string, temp = tmpdir()): Promise<string[]> {
  const stale = staleWorktrees(await git(path, ['worktree', 'list', '--porcelain']), temp);
  await Promise.all(stale.map((tree) => removeTree(path, tree, temp)));
  await git(path, ['worktree', 'prune']);
  return stale;
}

async function removeTree(clone: string, tree: string, temp: string) {
  await git(clone, ['worktree', 'remove', '--force', tree]).catch(() => undefined);
  if (ownedBy(tree, temp)) await rm(dirname(tree), { recursive: true, force: true });
}

function ownedBy(path: string, temp: string): boolean {
  const parent = dirname(path);
  return dirname(parent) === join(temp) && basename(parent).startsWith('tolva-');
}

function listed(listing: string): Listed[] {
  return listing
    .split('\n\n')
    .map((block) => block.split('\n').filter(Boolean))
    .filter((lines) => lines[0]?.startsWith('worktree '))
    .map((lines) => ({
      path: (lines[0] ?? '').slice('worktree '.length),
      locked: lines.some((line) => line.startsWith('locked')),
      prunable: lines.some((line) => line.startsWith('prunable')),
    }));
}
