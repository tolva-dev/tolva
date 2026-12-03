import { posix } from 'node:path';
import type { FileSystem } from '@tolva/plugin';

/**
 * The entry files of every published package: what its package.json `exports`, `main`, `module`,
 * `types`, and `typings` name, mapped from build output to the sources beside it (`dist/index.js`
 * is `src/index.ts`) where only those exist. A private package has no public API; a wildcard export
 * makes its whole directory public.
 */
export async function packageEntries(fs: FileSystem): Promise<string[]> {
  const known = new Set(await fs.glob('**/*'));
  const manifests = await fs.glob('**/package.json');
  const texts = await Promise.all(manifests.map((path) => fs.read(path)));
  return manifests.flatMap((path, index) =>
    named(texts[index] ?? '').flatMap((entry) => located(posix.dirname(path), entry, known)),
  );
}

const fields = ['exports', 'main', 'module', 'types', 'typings'];

/** Every path a package.json names as an entry; none for a private or unparsable one. */
function named(text: string): string[] {
  const manifest = parse(text);
  if (!manifest || manifest.private === true) return [];
  return fields.flatMap((field) => leaves(manifest[field]));
}

function parse(text: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

/** The strings of an `exports` map's conditions, at any depth. */
function leaves(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value !== 'object' || value === null) return [];
  return Object.values(value).flatMap(leaves);
}

function located(directory: string, entry: string, known: ReadonlySet<string>): string[] {
  const path = posix.normalize(posix.join(directory, entry));
  if (path.includes('*')) return [`${posix.dirname(path.slice(0, path.indexOf('*') + 1))}/`];
  return candidates(path, directory)
    .filter((each) => known.has(each))
    .slice(0, 1);
}

/** The path itself, then sources for built output: TypeScript extensions, and `src` for `dist`. */
function candidates(path: string, directory: string): string[] {
  const relative = posix.relative(directory, path);
  const source = relative.replace(/^(dist|lib|build|out)\//, 'src/');
  const bases = [...new Set([path, posix.join(directory, source)])];
  return bases.flatMap((base) => [base, ...sourcesOf(base)]);
}

function sourcesOf(path: string): string[] {
  const stem = path.replace(/\.d\.ts$|\.(?:[cm]?jsx?)$/, '');
  return stem === path ? [] : ['.ts', '.tsx', '.mts', '.cts', '.js'].map((ext) => stem + ext);
}
