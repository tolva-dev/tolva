import {
  blobUpdates,
  jsonEntries,
  keyedUpdates,
  keyLine,
  type ChangedLines,
  type DependencyUpdate,
  type Entry,
} from '@tolva/plugin';

const lockedPackages = {
  key: keyLine(/^"(?!dependencies")([^"]+)": \{$/),
  version: /^"resolved": "([^"]+)",?$/,
};

type Locked = { resolved?: unknown } | null;
type PackagesLock = { dependencies?: Record<string, Record<string, Locked>> };

/**
 * The packages each target framework resolves in the whole packages.lock.json files; without both,
 * a `resolved` line named by the package key before it in the hunk.
 */
export function packagesLockUpdates(file: ChangedLines): DependencyUpdate[] {
  return (
    blobUpdates(file, 'nuget', (text) => jsonEntries(text, lockEntries)) ??
    keyedUpdates(file, 'nuget', lockedPackages)
  );
}

function lockEntries(json: unknown): Entry[] {
  const frameworks = Object.values((json as PackagesLock).dependencies ?? {});
  return frameworks.flatMap((packages) =>
    Object.entries(packages).flatMap(([name, locked]) =>
      typeof locked?.resolved === 'string' ? [[name, locked.resolved] as const] : [],
    ),
  );
}
