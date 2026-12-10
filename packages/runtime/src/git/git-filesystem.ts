import { matchesGlob } from 'node:path';
import type { FileSystem } from '@tolva/core';
import { CliError } from '../cli/errors.ts';
import { committedBlame } from './blame.ts';
import { batchObjectReader, type ObjectReader } from './cat-file.ts';
import { git, gitBytes } from './git.ts';
import { batchTakesNul } from './git-version.ts';

/**
 * The files of a commit, each read as text from git once (a revision does not change), all through
 * one `git cat-file --batch` rather than a process per file. Paths come from the tree, which a
 * pull request controls: a path with a newline is read through its own `git show` where git is too
 * old for NUL-terminated batch input.
 */
export async function gitFileSystem(root: string, revision: string): Promise<FileSystem> {
  const commit = await resolveCommit(root, revision);
  const [listing, tree, prefix, nul] = await Promise.all([
    git(root, ['ls-tree', '-r', '-z', '--name-only', commit]),
    gitLine(root, ['rev-parse', `${commit}^{tree}`]),
    gitLine(root, ['rev-parse', '--show-prefix']),
    batchTakesNul(),
  ]);
  const paths = listing.split('\0').filter(Boolean);
  const known = new Set(paths);
  const blame = committedBlame(root, commit, tree);
  const object = objectReader(root, nul);
  const bytes = (path: string) => object(`${commit}:${prefix}${path}`);
  const show = once(async (path: string) => (await bytes(path)).toString('utf8'));
  return {
    read: async (path) => (known.has(path) ? show(path) : undefined),
    readBytes: async (path) => (known.has(path) ? bytes(path) : undefined),
    glob: async (pattern) => paths.filter((path) => matchesGlob(path, pattern)).sort(),
    blame: async (path) => (known.has(path) ? blame(path) : undefined),
  };
}

/** The batch reader, or a `git show` per object for a spec the batch cannot take. */
function objectReader(root: string, nul: boolean): ObjectReader {
  const batch = batchObjectReader(root, nul);
  return (spec) => (nul || !spec.includes('\n') ? batch(spec) : gitBytes(root, ['show', spec]));
}

async function gitLine(root: string, args: string[]): Promise<string> {
  return (await git(root, args)).trim();
}

async function resolveCommit(root: string, revision: string): Promise<string> {
  try {
    return await gitLine(root, ['rev-parse', '--verify', `${revision}^{commit}`]);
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
