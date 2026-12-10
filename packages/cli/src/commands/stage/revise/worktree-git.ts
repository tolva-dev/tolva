import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { GitAuthor } from '@tolva/forge';
import { botIdentity, git } from '@tolva/runtime/git/git.ts';

const sh = promisify(execFile);

export function shell(path: string, command: string) {
  return sh('sh', ['-c', command], { cwd: path, maxBuffer: 64 * 1024 * 1024 });
}

/** Commits every change in the worktree, if there is any, as the bot. */
export async function commitChanges(path: string, message: string, author: GitAuthor | undefined) {
  if (!(await git(path, ['status', '--porcelain'])).trim()) return;
  await git(path, ['add', '-A']);
  await commit(path, author, ['-m', message]);
}

export function commit(
  path: string,
  author: GitAuthor | undefined,
  args: string[],
  command: string[] = ['commit'],
) {
  const env = botIdentity(author);
  return git(path, ['-c', 'commit.gpgsign=false', ...command, ...args], { env });
}

export async function headOf(path: string): Promise<string> {
  return (await git(path, ['rev-parse', 'HEAD'])).trim();
}
