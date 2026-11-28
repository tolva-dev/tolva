import { glob, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FileSystem } from '@tolva/core';

export function nodeFileSystem(root: string): FileSystem {
  return {
    read: (path) =>
      readFile(join(root, path), 'utf8').catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT' || error.code === 'EISDIR') return undefined;
        throw error;
      }),
    glob: async (pattern) => {
      const paths: string[] = [];
      for await (const path of glob(pattern, { cwd: root })) paths.push(path);
      return paths.sort();
    },
  };
}
