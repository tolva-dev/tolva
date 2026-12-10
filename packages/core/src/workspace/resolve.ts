import { dirname, posix } from 'node:path';
import type { Ecosystem, WorkspacePackage } from '../contracts/plugin.ts';
import type { FileSystem } from '../contracts/filesystem.ts';
import type { PackageOverrides, PackagesConfig } from './config.ts';

/** A package of the repository: a directory below the root with a unique name. */
export interface RepositoryPackage extends WorkspacePackage {
  overrides?: PackageOverrides;
}

/** The repository's packages under its `packages` config, sorted by path; none without one. */
export async function resolvePackages(
  fs: FileSystem,
  ecosystems: readonly Ecosystem[],
  config: PackagesConfig | undefined,
): Promise<RepositoryPackage[]> {
  if (!config) return [];
  const detected = config.detect === false ? [] : await detectedPackages(fs, ecosystems);
  const included = await includedPackages(fs, config.include ?? []);
  const excluded = (path: string) =>
    (config.exclude ?? []).some((glob) => posix.matchesGlob(path, glob));
  const kept = uniqueNames(firstPerPath([...detected, ...included])).filter(
    (p) => !excluded(p.path),
  );
  return internalDependencies(kept).map((p) => withOverrides(p, config.overrides ?? {}));
}

async function detectedPackages(fs: FileSystem, ecosystems: readonly Ecosystem[]) {
  const found = await Promise.all(
    ecosystems.map((ecosystem) => ecosystem.workspacePackages?.(fs).catch(() => []) ?? []),
  );
  return found.flat();
}

/** Directories matching a glob that hold a file, named by their path. */
async function includedPackages(fs: FileSystem, globs: readonly string[]) {
  const files = await Promise.all(
    globs.map(async (glob) => ({ glob, files: await fs.glob(`${glob}/*`) })),
  );
  const directories = files.flatMap(({ glob, files }) =>
    files.map((file) => dirname(file)).filter((directory) => posix.matchesGlob(directory, glob)),
  );
  return [...new Set(directories)].map((path) => ({ name: path, path, dependsOn: [] }));
}

function firstPerPath(packages: WorkspacePackage[]): WorkspacePackage[] {
  const byPath = new Map<string, WorkspacePackage>();
  packages
    .filter((p) => p.path !== '.' && p.path !== '')
    .forEach((p) => byPath.set(p.path, byPath.get(p.path) ?? p));
  return [...byPath.values()].toSorted((a, b) => a.path.localeCompare(b.path));
}

/** A name a shallower package already took falls back to the path. */
function uniqueNames(packages: WorkspacePackage[]): WorkspacePackage[] {
  const taken = new Set<string>();
  return packages.map((p) => {
    const name = taken.has(p.name) ? p.path : p.name;
    taken.add(name);
    return { ...p, name };
  });
}

function internalDependencies(packages: WorkspacePackage[]): WorkspacePackage[] {
  const names = new Set(packages.map((p) => p.name));
  return packages.map((p) => ({
    ...p,
    dependsOn: [...new Set(p.dependsOn)]
      .filter((name) => names.has(name) && name !== p.name)
      .toSorted(),
  }));
}

function withOverrides(
  pkg: WorkspacePackage,
  overrides: Readonly<Record<string, PackageOverrides>>,
): RepositoryPackage {
  const found = overrides[pkg.name] ?? overrides[pkg.path];
  return found ? { ...pkg, overrides: found } : pkg;
}
