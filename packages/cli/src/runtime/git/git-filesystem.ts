import { matchesGlob } from 'node:path';
import type { FileSystem } from '@tolva/core';
import { CliError } from '../cli/errors.ts';
import { committedBlame } from './blame.ts';
import { git, gitBytes } from './git.ts';

export async function gitFileSystem(root: string, revision: string): Promise<FileSystem> {
  const commit = await resolveCommit(root, revision);
  const listing = await git(root, ['ls-tree', '-r', '--name-only', commit]);
  const paths = listing.split('\n').filter(Boolean);
  const known = new Set(paths);
  const tree = (await git(root, ['rev-parse', `${commit}^{tree}`])).trim();
  const blame = committedBlame(root, commit, tree);
  return {
    read: async (path) =>
      known.has(path) ? git(root, ['show', `${commit}:./${path}`]) : undefined,
    readBytes: async (path) =>
      known.has(path) ? gitBytes(root, ['show', `${commit}:./${path}`]) : undefined,
    glob: async (pattern) => paths.filter((path) => matchesGlob(path, pattern)).sort(),
    blame: async (path) => (known.has(path) ? blame(path) : undefined),
  };
}

async function resolveCommit(root: string, revision: string): Promise<string> {
  try {
    return (await git(root, ['rev-parse', '--verify', `${revision}^{commit}`])).trim();
  } catch {
    throw new CliError(`cannot resolve "${revision}" to a commit`);
  }
}
