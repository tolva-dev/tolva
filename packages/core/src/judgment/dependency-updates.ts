import type { DependencyUpdate, DependencyUpdateReader } from '../contracts/plugin.ts';
import type { DiffFile } from './transition.ts';

/** The dependency updates in a diff, as the registered readers find them, file by file. */
export function dependencyUpdates(
  files: readonly DiffFile[],
  readers: readonly DependencyUpdateReader[],
): DependencyUpdate[] {
  return files.flatMap((file) => readers.flatMap((reader) => reader.read(file)));
}
