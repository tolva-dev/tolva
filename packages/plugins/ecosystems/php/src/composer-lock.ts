import {
  blobUpdates,
  jsonEntries,
  keyedUpdates,
  keyLine,
  type ChangedLines,
  type DependencyUpdate,
  type Entry,
} from '@tolva/plugin';
import { lockedOf } from './lockfile.ts';

const lockedPackages = {
  key: keyLine(/^"name": "([^"]+)",?$/),
  version: /^"version": "([^"]+)",?$/,
};

/** The packages of the whole composer.lock files, else a version line named in its hunk. */
export function lockedUpdates(file: ChangedLines): DependencyUpdate[] {
  return (
    blobUpdates(file, 'composer', (text) => jsonEntries(text, composerEntries)) ??
    keyedUpdates(file, 'composer', lockedPackages)
  );
}

function composerEntries(json: unknown): Entry[] {
  return lockedOf(json).map(({ name, version }) => [name, version] as const);
}
