import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { git } from './git.ts';

export interface FileChange {
  path: string;
  content: string;
}

export async function commitFiles(
  root: string,
  base: string,
  files: FileChange[],
  message: string,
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
    return (await git(root, ['commit-tree', tree, '-p', base, '-m', message])).trim();
  } finally {
    await rm(index, { force: true });
  }
}
