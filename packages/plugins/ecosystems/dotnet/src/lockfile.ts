import { posix } from 'node:path';
import type { FileSystem, Locked, LockfileSpec } from '@tolva/plugin';

type Resolved = { type?: unknown; resolved?: unknown } | null;
type PackagesLock = { dependencies?: Record<string, Record<string, Resolved>> };

const projects = '**/*.{csproj,fsproj}';
const lockSetting =
  /<RestorePackagesWithLockFile>\s*(true|false)\s*<\/RestorePackagesWithLockFile>/i;
const reference = /<PackageReference\s+Include\s*=\s*["']([^"'$]+)["']/gi;

/**
 * packages.lock.json, expected beside every project that turns on `RestorePackagesWithLockFile`,
 * itself or through the nearest Directory.Build.props. NuGet resolves one version of a package per
 * target framework, so each framework is its own environment; only the root one is read.
 */
export const packagesLock: LockfileSpec = {
  path: 'packages.lock.json',
  packageManager: 'nuget',
  parse: (text) =>
    frameworkPackages(text)
      .filter(({ type }) => type !== 'Project')
      .map(lockedOf),
  expected: async (fs) => {
    const all = await fs.glob(projects);
    const locking = await Promise.all(all.map((project) => locksPackages(fs, project)));
    return all
      .filter((_, index) => locking[index])
      .map((project) => posix.join(posix.dirname(project), 'packages.lock.json'));
  },
  unlocked: async (text, fs) => {
    const direct = frameworkPackages(text).filter(({ type }) => type === 'Direct');
    const locked = new Set(direct.map(({ name }) => name.toLowerCase()));
    const references = await rootReferences(fs);
    return references.filter((name) => !locked.has(name.toLowerCase()));
  },
};

interface FrameworkPackage extends Locked {
  type: unknown;
}

function frameworkPackages(text: string): FrameworkPackage[] {
  const frameworks = Object.entries((JSON.parse(text) as PackagesLock).dependencies ?? {});
  return frameworks.flatMap(([environment, packages]) =>
    Object.entries(packages).flatMap(([name, entry]) => [
      { name, version: String(entry?.resolved ?? ''), environment, type: entry?.type },
    ]),
  );
}

function lockedOf({ name, version, environment }: FrameworkPackage): Locked {
  return { name, version, ...(environment && { environment }) };
}

/** The project's own setting, else that of the nearest Directory.Build.props above it. */
async function locksPackages(fs: FileSystem, project: string): Promise<boolean> {
  const directories = ancestors(posix.dirname(project));
  const files = [project, ...directories.map((each) => posix.join(each, 'Directory.Build.props'))];
  const texts = await Promise.all(files.map((file) => fs.read(file)));
  const setting = texts.map((text) => lockSetting.exec(text ?? '')?.[1]).find(Boolean);
  return setting?.toLowerCase() === 'true';
}

function ancestors(directory: string): string[] {
  return directory === '.' ? ['.'] : [directory, ...ancestors(posix.dirname(directory))];
}

async function rootReferences(fs: FileSystem): Promise<string[]> {
  const texts = await Promise.all(
    (await fs.glob('*.{csproj,fsproj}')).map((each) => fs.read(each)),
  );
  const names = texts.flatMap((text) =>
    [...(text ?? '').matchAll(reference)].map((m) => m[1] ?? ''),
  );
  return [...new Set(names)].toSorted();
}
