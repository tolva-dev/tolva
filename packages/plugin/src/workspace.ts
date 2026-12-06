import { dirname, posix } from 'node:path';
import type { FileSystem } from './contract.ts';

/** One package of a workspace, as its ecosystem's manifests declare it. */
export interface WorkspacePackage {
  /** What the manifest calls it, as `@tolva/cli` or a crate name; the path when nothing names it. */
  name: string;
  /** Its directory relative to the root, without a trailing slash. */
  path: string;
  /** Names of the packages it depends on; ones outside the workspace are dropped when resolved. */
  dependsOn: string[];
}

/**
 * The directories that hold `manifest` under the workspace's member globs, as `packages/*`;
 * a glob starting with `!` excludes, as in pnpm and npm. The root itself is never a member.
 */
export async function memberDirectories(
  fs: FileSystem,
  globs: readonly string[],
  manifest: string,
): Promise<string[]> {
  const excluded = globs.filter((glob) => glob.startsWith('!')).map((glob) => clean(glob.slice(1)));
  const included = globs.filter((glob) => !glob.startsWith('!')).map(clean);
  const found = await Promise.all(included.map((glob) => fs.glob(posix.join(glob, manifest))));
  const directories = found.flat().map((path) => dirname(path));
  return [...new Set(directories)]
    .filter((directory) => directory !== '.')
    .filter((directory) => !excluded.some((glob) => posix.matchesGlob(directory, glob)))
    .toSorted();
}

function clean(glob: string): string {
  const parts = glob.split('/').filter((part) => part !== '');
  return (parts[0] === '.' ? parts.slice(1) : parts).join('/');
}
