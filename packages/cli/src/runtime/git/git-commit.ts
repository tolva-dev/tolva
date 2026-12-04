import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { GitAuthor } from '@tolva/forge';
import { tempDir } from '../storage/temp.ts';
import { botIdentity, git } from './git.ts';

export interface FileChange {
  path: string;
  content: string;
}

export async function commitFiles(
  root: string,
  base: string,
  files: FileChange[],
  message: string,
  author?: GitAuthor,
) {
  const scratch = await tempDir('index-');
  const index = join(scratch, 'index');
  const env = { GIT_INDEX_FILE: index };
  try {
    await git(root, ['read-tree', base], { env });
    for (const file of files) {
      const blob = (
        await git(root, ['hash-object', '-w', '--stdin'], { input: file.content })
      ).trim();
      await git(root, ['update-index', '--add', '--cacheinfo', `100644,${blob},${file.path}`], {
        env,
      });
    }
    const tree = (await git(root, ['write-tree'], { env })).trim();
    const args = ['commit-tree', tree, '-p', base, '-m', message];
    return (await git(root, args, { env: botIdentity(author) })).trim();
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

/** Commits everything changed in the worktree on `branch` as the forge's identity; the commit. */
export async function commitOn(path: string, branch: string, message: string, author?: GitAuthor) {
  await git(path, ['checkout', '--quiet', '-B', branch]);
  await git(path, ['add', '-A']);
  await git(path, ['-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', message], {
    env: botIdentity(author),
  });
  return (await git(path, ['rev-parse', 'HEAD'])).trim();
}
