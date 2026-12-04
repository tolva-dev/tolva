import { withCloneLock } from '../../../runtime/git/fetch.ts';
import { git } from '../../../runtime/git/git.ts';
import { historyBranch } from '../../../runtime/history/history-store.ts';

const pullRefs = ['refs/tolva/pull/', 'refs/tolva/revise/'];

/**
 * Removes what commands left in a clone that no open pull request needs any more: the fetched heads
 * of closed pull requests (`refs/tolva/pull|revise/<n>`) and local `tolva/*` branches merged into
 * the default branch the clone is reset to. A branch a worktree still has checked out is kept. Returns what went.
 */
export async function pruneCloneRefs(path: string, open: readonly number[]): Promise<string[]> {
  return withCloneLock(path, async () => [
    ...(await closedPullRefs(path, new Set(open))),
    ...(await mergedBranches(path)),
  ]);
}

async function closedPullRefs(path: string, open: ReadonlySet<number>): Promise<string[]> {
  const refs = await refNames(path, ['for-each-ref', '--format=%(refname)', ...pullRefs]);
  const closed = refs.filter((ref) => !open.has(Number(ref.split('/').at(-1))));
  if (closed.length > 0)
    await git(path, ['update-ref', '--stdin'], {
      input: closed.map((ref) => `delete ${ref}\n`).join(''),
    });
  return closed;
}

async function mergedBranches(path: string): Promise<string[]> {
  const listing = ['for-each-ref', '--merged', 'HEAD', '--format=%(refname:short)'];
  const merged = await refNames(path, [...listing, 'refs/heads/tolva/']);
  const deletable = merged.filter((branch) => branch !== historyBranch);
  const deleted = await deletable.reduce<Promise<string[]>>(
    async (done, branch) => [
      ...(await done),
      ...((await deleteBranch(path, branch)) ? [branch] : []),
    ],
    Promise.resolve([]),
  );
  return deleted;
}

/** Deletes a merged branch; false when git keeps it, such as one a worktree has checked out. */
async function deleteBranch(path: string, branch: string): Promise<boolean> {
  return git(path, ['branch', '--quiet', '-d', branch]).then(
    () => true,
    () => false,
  );
}

async function refNames(path: string, args: string[]): Promise<string[]> {
  return (await git(path, args)).split('\n').filter(Boolean);
}
