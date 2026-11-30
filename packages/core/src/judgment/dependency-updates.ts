import type {
  ChangedLines,
  DependencyUpdate,
  DependencyUpdateReader,
} from '../contracts/plugin.ts';

/**
 * The dependency updates in a diff, as the registered readers find them, file by file; an update a
 * manifest and its lockfile both show is kept once. Files may carry their whole base and head.
 */
export function dependencyUpdates(
  files: readonly ChangedLines[],
  readers: readonly DependencyUpdateReader[],
): DependencyUpdate[] {
  const updates = files.flatMap((file) => readers.flatMap((reader) => reader.read(file)));
  const key = ({ ecosystem, name, from, to }: DependencyUpdate) =>
    [ecosystem, name, from, to].join(' ');
  const keys = updates.map(key);
  return updates.filter((update, index) => keys.indexOf(key(update)) === index);
}
