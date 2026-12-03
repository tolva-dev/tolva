import type { FileSystem } from '@tolva/plugin';

/** Every Java source outside an `internal` package. */
export async function packageSources(fs: FileSystem): Promise<string[]> {
  const paths = await fs.glob('**/*.java');
  return paths.filter((path) => !path.split('/').includes('internal'));
}
