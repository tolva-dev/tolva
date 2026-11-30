import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { GitAuthor } from '@tolva/forge';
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
  const index = join(tmpdir(), `tolva-index-${process.pid}-${Date.now()}`);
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
    await rm(index, { force: true });
  }
}
