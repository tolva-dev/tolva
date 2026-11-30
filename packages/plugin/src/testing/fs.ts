import { matchesGlob } from 'node:path';
import type { FileSystem } from '../contract.ts';

/** A repository of in-memory files by path; `glob` answers sorted paths. */
export function memoryFs(files: Record<string, string>): FileSystem {
  return {
    read: async (path) => files[path],
    glob: async (pattern) =>
      Object.keys(files)
        .filter((path) => matchesGlob(path, pattern))
        .sort(),
  };
}
