import { parseHistory, serializeHistory, type HistoryEntry } from '@tolva/core';
import type { GitAuthor } from '@tolva/forge';
import { fetchIfPresent, withCloneLock } from '../git/fetch.ts';
import { botIdentity, git, gitOrUndefined } from '../git/git.ts';

export const historyBranch = 'tolva/history';
const localRef = `refs/heads/${historyBranch}`;
const remoteRef = `refs/remotes/origin/${historyBranch}`;
const file = 'indicators.jsonl';

export async function readHistory(root: string): Promise<HistoryEntry[]> {
  const ref = await latestRef(root);
  if (!ref) return [];
  return parseHistory((await gitOrUndefined(root, ['show', `${ref}:${file}`])) ?? '');
}

/** Fetches origin's history branch; none there yet is no error, any other failure is thrown. */
export async function fetchHistory(root: string): Promise<void> {
  await fetchIfPresent(root, [`+${localRef}:${remoteRef}`]);
}

/**
 * Commits the entry onto the latest history and moves the local branch to it only if no one moved
 * it meanwhile (compare-and-swap); a concurrent recorder makes this fail instead of being lost.
 */
export async function appendHistory(
  root: string,
  entry: HistoryEntry,
  author?: GitAuthor,
): Promise<string> {
  const [parent, local] = await Promise.all([latestRef(root), resolve(root, localRef)]);
  const entries = [...(await readHistory(root)), entry];
  const blob = (
    await git(root, ['hash-object', '-w', '--stdin'], { input: serializeHistory(entries) })
  ).trim();
  const tree = (await git(root, ['mktree'], { input: `100644 blob ${blob}\t${file}\n` })).trim();
  const parents = parent ? ['-p', parent] : [];
  const message = `Record indicators for ${entry.commit}`;
  const args = ['commit-tree', tree, ...parents, '-m', message];
  const commit = (await git(root, args, { env: botIdentity(author) })).trim();
  await withCloneLock(root, () => git(root, ['update-ref', localRef, commit, local ?? '']));
  return commit;
}

/** Where origin's history branch was when it was last fetched: the lease its push takes. */
export async function fetchedHistory(root: string): Promise<string | null> {
  return (await resolve(root, remoteRef)) ?? null;
}

async function latestRef(root: string): Promise<string | undefined> {
  const [local, remote] = await Promise.all([resolve(root, localRef), resolve(root, remoteRef)]);
  if (!local || !remote) return local ?? remote;
  const remoteIsAncestor = await gitOrUndefined(root, [
    'merge-base',
    '--is-ancestor',
    remote,
    local,
  ]);
  return remoteIsAncestor === undefined ? remote : local;
}

async function resolve(root: string, ref: string): Promise<string | undefined> {
  return (
    (await gitOrUndefined(root, ['rev-parse', '--verify', '--quiet', ref]))?.trim() || undefined
  );
}
