import { matchesGlob } from 'node:path';
import type { FileSystem } from './filesystem.ts';

export function memoryFs(files: Record<string, string>): FileSystem {
  return {
    read: async (path) => files[path],
    glob: async (pattern) =>
      Object.keys(files)
        .filter((path) => matchesGlob(path, pattern))
        .sort(),
  };
}
