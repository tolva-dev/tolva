import type { ChangedLines, DiffFile } from '@tolva/core';
import { gitOrUndefined } from '../../../../runtime/git/git.ts';

/** More changed files than a dependency update touches; past it, readers see the hunks only. */
const maxFiles = 100;

/** The two revisions a review compares: the merge base and the pull request head. */
export interface Revisions {
  root: string;
  base: string;
  head: string;
}

/** The changed files with their whole base and head blobs, for readers that compare entries. */
export async function withContents(
  files: readonly DiffFile[],
  revisions: Revisions,
): Promise<ChangedLines[]> {
  if (files.length > maxFiles) return [...files];
  return Promise.all(files.map((file) => contentsOf(file, revisions)));
}

async function contentsOf(file: DiffFile, { root, base, head }: Revisions): Promise<ChangedLines> {
  const [before, after] = await Promise.all([
    gitOrUndefined(root, ['show', `${base}:${file.path}`]),
    file.deleted ? undefined : gitOrUndefined(root, ['show', `${head}:${file.path}`]),
  ]);
  return {
    ...file,
    ...(before !== undefined && { base: before }),
    ...(after !== undefined && { head: after }),
  };
}
