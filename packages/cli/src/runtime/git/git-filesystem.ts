import { matchesGlob } from 'node:path';
import type { FileSystem } from '@tolva/core';
import { CliError } from '../cli/errors.ts';
import { committedBlame } from './blame.ts';
import { git, gitBytes } from './git.ts';

/** The files of a commit, each read as text from git once: a revision does not change. */
export async function gitFileSystem(root: string, revision: string): Promise<FileSystem> {
  const commit = await resolveCommit(root, revision);
  const listing = await git(root, ['ls-tree', '-r', '--name-only', commit]);
  const paths = listing.split('\n').filter(Boolean);
  const known = new Set(paths);
  const tree = (await git(root, ['rev-parse', `${commit}^{tree}`])).trim();
  const blame = committedBlame(root, commit, tree);
  const show = once((path: string) => git(root, ['show', `${commit}:./${path}`]));
  return {
    read: async (path) => (known.has(path) ? show(path) : undefined),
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

/** `read` called at most once per path; later calls share the first one's result. */
function once(read: (path: string) => Promise<string>): (path: string) => Promise<string> {
  const reads = new Map<string, Promise<string>>();
  return (path) => {
    const started = reads.get(path) ?? read(path);
    reads.set(path, started);
    return started;
  };
}
