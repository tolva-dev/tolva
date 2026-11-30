import { git } from './git.ts';

/** Where the origin remote's branch is now, or null when it does not exist: a push's lease. */
export async function remoteBranch(root: string, branch: string): Promise<string | null> {
  const listed = await git(root, ['ls-remote', 'origin', `refs/heads/${branch}`]);
  return listed.split('\t')[0]?.trim() || null;
}
