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
  key: keyLine(/^"name": "([^"]+)",?$/),
  version: /^"version": "([^"]+)",?$/,
};

type Package = { name?: unknown; version?: unknown } | null;
type ComposerLock = Partial<Record<'packages' | 'packages-dev', Package[]>>;

/** The packages of the whole composer.lock files, else a version line named in its hunk. */
export function lockedUpdates(file: ChangedLines): DependencyUpdate[] {
  return (
    blobUpdates(file, 'composer', (text) => jsonEntries(text, composerEntries)) ??
    keyedUpdates(file, 'composer', lockedPackages)
  );
}

function composerEntries(json: unknown): Entry[] {
  const lock = json as ComposerLock;
  return [...(lock.packages ?? []), ...(lock['packages-dev'] ?? [])].flatMap((entry) =>
    typeof entry?.name === 'string' && typeof entry.version === 'string'
      ? [[entry.name, entry.version] as const]
      : [],
  );
}
