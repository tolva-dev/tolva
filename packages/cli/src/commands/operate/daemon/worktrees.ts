import { readFile, rm } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { processAlive } from '../../../runtime/daemon/process.ts';
import { git } from '../../../runtime/git/git.ts';
import { worktreeOwnerFile } from '../../../runtime/git/worktree.ts';
import { runPrefix, tempBase } from '../../../runtime/storage/temp.ts';
import {
  ownerAlive,
  parseOwner,
  startTimeOf,
  type ProcessOwner,
} from '../../../runtime/locks/owner.ts';

/** One entry of `git worktree list --porcelain`. */
interface Listed {
  path: string;
  locked: boolean;
  prunable: boolean;
}

/**
 * Pure: the worktrees a crashed run left behind in a clone: entries whose directory is gone, and
 * tolva's own temporary checkouts (`<temp base>/run-<pid>/<dir>/tree`) whose owner process is no longer alive. The
 * clone, locked worktrees, checkouts a live run (a stuck one included) still owns, and any other
 * checkout are kept.
 */
export function staleWorktrees(
  listing: string,
  temp: string,
  ownerAlive: (path: string) => boolean,
): string[] {
  return listed(listing)
    .slice(1)
    .filter((tree) => !tree.locked)
    .filter((tree) => tree.prunable || (ownedBy(tree.path, temp) && !ownerAlive(tree.path)))
    .map((tree) => tree.path);
}

/** Removes the orphaned worktrees of a clone and their temporary directories; returns them. */
export async function removeStaleWorktrees(
  path: string,
  temp = tempBase(),
  alive: (pid: number) => boolean = processAlive,
): Promise<string[]> {
  const listing = await git(path, ['worktree', 'list', '--porcelain']);
  const owners = await ownersOf(listing, temp);
  const stale = staleWorktrees(listing, temp, (tree) => {
    const owner = owners.get(tree);
    return owner !== undefined && ownerAlive(owner, { alive, startOf: startTimeOf });
  });
  await Promise.all(stale.map((tree) => removeTree(path, tree, temp)));
  await git(path, ['worktree', 'prune']);
  return stale;
}

/** The process each temporary worktree's marker names; none for a missing or unreadable one. */
async function ownersOf(listing: string, temp: string): Promise<Map<string, ProcessOwner>> {
  const owned = listed(listing).filter((tree) => ownedBy(tree.path, temp));
  const read = await Promise.all(
    owned.map(async ({ path }) => {
      const text = await readFile(join(dirname(path), worktreeOwnerFile), 'utf8').catch(() => '');
      return [path, markerOwner(text)] as const;
    }),
  );
  return new Map(read.flatMap(([path, owner]) => (owner ? [[path, owner] as const] : [])));
}

/** A marker's owner: its pid and start time, or a bare pid as markers before start times held. */
function markerOwner(text: string): ProcessOwner | undefined {
  const pid = Number.parseInt(text, 10);
  return parseOwner(text) ?? (Number.isInteger(pid) ? { pid, start: null } : undefined);
}

async function removeTree(clone: string, tree: string, temp: string) {
  await git(clone, ['worktree', 'remove', '--force', tree]).catch(() => undefined);
  if (ownedBy(tree, temp)) await rm(dirname(tree), { recursive: true, force: true });
}

function ownedBy(path: string, temp: string): boolean {
  const run = dirname(dirname(path));
  return dirname(run) === join(temp) && basename(run).startsWith(runPrefix);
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
