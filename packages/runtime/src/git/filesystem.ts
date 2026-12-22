import { execFile } from 'node:child_process';
import { glob, readFile } from 'node:fs/promises';
import { basename, join, matchesGlob } from 'node:path';
import { promisify } from 'node:util';
import type { FileSystem } from '@tolva/core';
import { workingBlame } from './blame.ts';

const sh = promisify(execFile);
const skipped = new Set(['node_modules', '.git']);
const excluded = (path: string) => skipped.has(basename(path));

/**
 * The working tree as tolva sees it. In a git repository that is the files git would commit
 * (tracked, plus untracked ones that are not ignored), so ignored secrets and build output stay out.
 */
export function nodeFileSystem(root: string): FileSystem {
  let listing: Promise<string[] | undefined> | undefined;
  return {
    read: (path) =>
      readFile(join(root, path), 'utf8').catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT' || error.code === 'EISDIR') return undefined;
        throw error;
      }),
    glob: async (pattern) => {
      const files = await (listing ??= gitFiles(root));
      if (!files) return walk(root, pattern);
      return files.filter((path) => matchesGlob(path, pattern)).sort();
    },
    blame: workingBlame(root),
  };
}

async function gitFiles(root: string): Promise<string[] | undefined> {
  const args = ['ls-files', '--cached', '--others', '--exclude-standard', '-z'];
  return sh('git', args, { cwd: root, maxBuffer: 256 * 1024 * 1024 }).then(
    ({ stdout }) => stdout.split('\0').filter(Boolean),
    () => undefined,
  );
}

async function walk(root: string, pattern: string): Promise<string[]> {
  const paths: string[] = [];
  for await (const path of glob(pattern, { cwd: root, exclude: excluded })) paths.push(path);
  return paths.sort();
}
