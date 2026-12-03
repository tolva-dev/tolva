import type { FileSystem } from '@tolva/plugin';

/** Every file of an importable package: outside `internal` directories and not `package main`. */
export async function packageFiles(fs: FileSystem): Promise<string[]> {
  const paths = (await fs.glob('**/*.go')).filter((path) => !internal(path));
  const texts = await Promise.all(paths.map((path) => fs.read(path)));
  return paths.filter((_, index) => !/^package\s+main\b/m.test(texts[index] ?? ''));
}

function internal(path: string): boolean {
  return path.split('/').includes('internal') || path.endsWith('_test.go');
}
