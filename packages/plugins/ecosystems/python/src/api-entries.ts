import type { FileSystem } from '@tolva/plugin';

/** Every package's `__init__.py`: its imports are what the package offers. */
export async function packageInits(fs: FileSystem): Promise<string[]> {
  return fs.glob('**/__init__.py');
}
