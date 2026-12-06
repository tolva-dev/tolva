import type { WorkspacePackage } from '../contracts/plugin.ts';

/** Which package's path holds a file: the deepest one, or undefined outside every package. */
export function packageOwner(
  packages: readonly WorkspacePackage[],
): (path: string) => string | undefined {
  const deepestFirst = packages.map((p) => p.path).toSorted((a, b) => b.length - a.length);
  const cache = new Map<string, string | undefined>();
  return (path) => {
    if (!cache.has(path))
      cache.set(
        path,
        deepestFirst.find((dir) => holds(dir, path)),
      );
    return cache.get(path);
  };
}

function holds(directory: string, path: string): boolean {
  return path === directory || path.startsWith(`${directory}/`);
}
