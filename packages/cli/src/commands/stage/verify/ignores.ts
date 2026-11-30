import {
  addedIgnores,
  ignoreFilePaths,
  readIgnoreFiles,
  type DiffFile,
  type Module,
  type TransitionFinding,
} from '@tolva/core';
import { gitOrUndefined } from '../../../runtime/git/git.ts';

/**
 * Ignores the change adds to any ignore file the modules' tools read under the policy's module
 * config, each file read at base and head.
 */
export async function ignoreFindings(
  root: string,
  { base, head }: { base: string; head: string },
  files: readonly DiffFile[],
  { modules, config }: { modules: readonly Module[]; config?: Readonly<Record<string, unknown>> },
): Promise<TransitionFinding[]> {
  const known = readIgnoreFiles(modules, config);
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
