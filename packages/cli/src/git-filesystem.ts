import { execFile } from 'node:child_process';
import { matchesGlob } from 'node:path';
import { promisify } from 'node:util';
import type { FileSystem } from '@tolva/core';
import { CliError } from './errors.ts';

const run = promisify(execFile);
const maxBuffer = 64 * 1024 * 1024;

export async function gitFileSystem(root: string, revision: string): Promise<FileSystem> {
  const commit = await resolveCommit(root, revision);
  const listing = await git(root, ['ls-tree', '-r', '--name-only', commit]);
  const paths = listing.split('\n').filter(Boolean);
  const known = new Set(paths);
  return {
    read: async (path) =>
      known.has(path) ? git(root, ['show', `${commit}:./${path}`]) : undefined,
    glob: async (pattern) => paths.filter((path) => matchesGlob(path, pattern)).sort(),
  };
}

async function resolveCommit(root: string, revision: string): Promise<string> {
  try {
    return (await git(root, ['rev-parse', '--verify', `${revision}^{commit}`])).trim();
  } catch {
    throw new CliError(`cannot resolve "${revision}" to a commit`);
  }
}

async function git(root: string, args: string[]): Promise<string> {
  return (await run('git', args, { cwd: root, maxBuffer, encoding: 'utf8' })).stdout;
}
