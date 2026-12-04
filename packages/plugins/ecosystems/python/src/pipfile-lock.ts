import {
  blobUpdates,
  jsonEntries,
  keyedUpdates,
  keyLine,
  type ChangedLines,
  type DependencyUpdate,
  type Entry,
  type Locked,
} from '@tolva/plugin';

const pipfilePackages = {
  key: keyLine(/^"([^"]+)": \{$/),
  version: /^"version": "==([^"]+)",?$/,
};

type Pinned = { version?: unknown } | null;
type PipfileLock = Partial<Record<'default' | 'develop', Record<string, Pinned>>>;

/**
 * The `default` and `develop` packages of the whole Pipfile.lock files; without both, a `version`
 * after its hashes is named by the package key before it in the hunk.
 */
export function pipfileUpdates(file: ChangedLines): DependencyUpdate[] {
  return (
    blobUpdates(file, 'pip', (text) => jsonEntries(text, pipfileEntries)) ??
    keyedUpdates(file, 'pip', pipfilePackages)
  );
}

/** The pinned `default` and `develop` packages of a Pipfile.lock. */
export function pipfileLocked(text: string): Locked[] {
  return pipfileEntries(JSON.parse(text)).map(([name, version]) => ({ name, version }));
}

function pipfileEntries(json: unknown): Entry[] {
  const lock = json as PipfileLock;
  return [lock.default, lock.develop].flatMap((section) =>
    Object.entries(section ?? {}).flatMap(([name, pinned]) => {
      const version = pinned?.version;
      return typeof version === 'string' && version.startsWith('==')
        ? [[name, version.slice(2)] as const]
        : [];
    }),
  );
}
