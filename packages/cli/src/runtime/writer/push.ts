import { git } from '../git/git.ts';
import type { Pusher } from './perform.ts';

/**
 * Pushes from the repository at `root`, whose object store holds commits made in its temporary
 * worktrees. The lease makes the push fail instead of overwriting a branch that moved.
 */
export function gitPusher(root: string): Pusher {
  return async (branch, commit, lease) => {
    const ref = `refs/heads/${branch}`;
    const args = ['push', '--quiet', `--force-with-lease=${ref}:${lease ?? ''}`];
    try {
      await git(root, [...args, 'origin', `${commit}:${ref}`]);
      return { pushed: true };
    } catch (error) {
      if (!/stale info|rejected/.test(String(error))) throw error;
      return { pushed: false, reason: `${branch} moved since it was read` };
    }
  };
}
