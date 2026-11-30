import {
  addedIgnores,
  ignoreFilePaths,
  type DiffFile,
  type Module,
  type TransitionFinding,
} from '@tolva/core';
import { gitOrUndefined } from '../../../runtime/git/git.ts';

/** Ignores the change adds to any tool's ignore file the modules know, read at base and head. */
export async function ignoreFindings(
  root: string,
  { base, head }: { base: string; head: string },
  files: readonly DiffFile[],
  modules: readonly Module[],
): Promise<TransitionFinding[]> {
  const known = modules.flatMap((module) => module.ignoreFiles ?? []);
  const paths = ignoreFilePaths(
    files.map((file) => file.path),
    known,
  );
  const changes = await Promise.all(
    paths.map(async (path) => ({
      path,
      before: await gitOrUndefined(root, ['show', `${base}:./${path}`]),
      after: await gitOrUndefined(root, ['show', `${head}:./${path}`]),
    })),
  );
  return addedIgnores(changes, known);
}
