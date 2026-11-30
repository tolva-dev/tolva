import { git } from '../git/git.ts';

/**
 * The files an edit changed in the worktree since the index: modified, deleted, and new. In the
 * middle of a merge, the base's own changes are staged, so only the agent's edits are listed.
 */
export async function editedFiles(path: string): Promise<string[]> {
  const [modified, created] = await Promise.all([
    git(path, ['diff', '--name-only']),
    git(path, ['ls-files', '--others', '--exclude-standard']),
  ]);
  return [...new Set(`${modified}\n${created}`.split('\n').filter(Boolean))];
}
