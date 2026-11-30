import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { git } from '../../../runtime/git/git.ts';

/**
 * Takes the worktree's status; the returned function puts back what changed since: files that
 * appeared are removed and tracked files that changed are checked out again. Ignored files stay.
 */
export async function snapshotWorktree(path: string): Promise<() => Promise<void>> {
  const before = await statusOf(path);
  if (!before) return async () => {};
  const known = new Set(before);
  return async () => {
    const changed = ((await statusOf(path)) ?? []).filter((entry) => !known.has(entry));
    const appeared = changed.filter(isUntracked).map(pathOf);
    const modified = changed.filter((entry) => !isUntracked(entry)).map(pathOf);
    await Promise.all(appeared.map((file) => rm(join(path, file), { force: true })));
    if (modified.length > 0) await git(path, ['checkout', '--', ...modified]);
  };
}

async function statusOf(path: string): Promise<string[] | undefined> {
  const args = ['status', '--porcelain', '-z', '--untracked-files=all'];
  return git(path, args).then(
    (status) => status.split('\0').filter(Boolean),
    () => undefined,
  );
}

function isUntracked(entry: string): boolean {
  return entry.startsWith('?? ');
}

function pathOf(entry: string): string {
  return entry.slice(3);
}
