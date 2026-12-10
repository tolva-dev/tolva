import { git } from './git.ts';

const branchName = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;

/** Where the origin remote's branch is now, or null when it does not exist: a push's lease. */
export async function remoteBranch(root: string, branch: string): Promise<string | null> {
  if (!branchName.test(branch) || branch.includes('..'))
    throw new Error(`Not a branch tolva pushes: ${branch}`);
  const listed = await git(root, ['ls-remote', 'origin', `refs/heads/${branch}`]);
  return listed.split('\t')[0]?.trim() || null;
}
