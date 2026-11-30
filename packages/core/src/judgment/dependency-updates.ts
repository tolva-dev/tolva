import type { DependencyUpdate, DependencyUpdateReader } from '../contracts/plugin.ts';
import type { DiffFile } from './transition.ts';

/**
 * The dependency updates in a diff, as the registered readers find them, file by file; an update a
 * manifest and its lockfile both show is kept once.
 */
export function dependencyUpdates(
  files: readonly DiffFile[],
  readers: readonly DependencyUpdateReader[],
): DependencyUpdate[] {
  const updates = files.flatMap((file) => readers.flatMap((reader) => reader.read(file)));
  const key = ({ ecosystem, name, from, to }: DependencyUpdate) =>
    [ecosystem, name, from, to].join(' ');
  const keys = updates.map(key);
  return updates.filter((update, index) => keys.indexOf(key(update)) === index);
}
