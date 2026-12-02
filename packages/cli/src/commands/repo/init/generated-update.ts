import type { FileSystem } from '@tolva/core';
import type { FileChange } from '../../../runtime/git/git-commit.ts';
import { refreshGenerated } from './generated.ts';
import type { GeneratedOutcome } from './render.ts';

/** The purpose and workflow on `--update`: what happened to each, and the files that change. */
export async function refreshedFiles(
  fs: FileSystem,
  fresh: readonly FileChange[],
): Promise<{ outcomes: GeneratedOutcome[]; changes: FileChange[] }> {
  const refreshes = await Promise.all(
    fresh.map(async (file) => ({
      path: file.path,
      ...refreshGenerated(await fs.read(file.path), file),
    })),
  );
  return {
    outcomes: refreshes.map(({ path, kind }) => ({ path, kind })),
    changes: refreshes.flatMap((each) =>
      each.kind === 'refreshed' ? [{ path: each.path, content: each.content }] : [],
    ),
  };
}
