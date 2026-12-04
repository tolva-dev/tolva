import { lstat, readdir } from 'node:fs/promises';
import { join } from 'node:path';

/** One thing a store holds that is kept or removed whole: a cache file, a recording, a clone. */
export interface Entry {
  path: string;
  bytes: number;
  /** When it was last written, the recency eviction goes by. */
  mtimeMs: number;
}

/** Every file under `root`, each an entry; a missing root has none. */
export async function fileEntries(root: string): Promise<Entry[]> {
  const files = (await walk(root)).filter((each) => each.isFile);
  return files.map(({ path, bytes, mtimeMs }) => ({ path, bytes, mtimeMs }));
}

/** The directories `depth` levels below `root`, each an entry with everything inside it. */
export async function directoryEntries(root: string, depth: number): Promise<Entry[]> {
  return Promise.all((await directoryPaths(root, depth)).map(entryOf));
}

/** The directories `depth` levels below `root`, without reading what is inside them. */
export async function directoryPaths(root: string, depth: number): Promise<string[]> {
  if (depth === 0) return [root];
  const children = await readdir(root, { withFileTypes: true }).catch(() => []);
  const dirs = children
    .filter((child) => child.isDirectory())
    .map((child) => join(root, child.name));
  return (await Promise.all(dirs.map((child) => directoryPaths(child, depth - 1)))).flat();
}

/** A file or directory as one entry, its size everything inside it. */
export async function entryOf(path: string): Promise<Entry> {
  const [stats, bytes] = await Promise.all([lstat(path), sizeOf(path)]);
  return { path, bytes, mtimeMs: stats.mtimeMs };
}

/** The bytes of a file, or of every file under a directory; 0 when it is missing. */
export async function sizeOf(path: string): Promise<number> {
  const stats = await lstat(path).catch(() => undefined);
  if (!stats?.isDirectory()) return stats?.size ?? 0;
  const files = (await walk(path)).filter((each) => each.isFile);
  return files.reduce((sum, file) => sum + file.bytes, 0);
}

interface Walked extends Entry {
  isFile: boolean;
}

async function walk(root: string): Promise<Walked[]> {
  const found = await readdir(root, { recursive: true, withFileTypes: true }).catch(() => []);
  const paths = found
    .filter((each) => each.isFile())
    .map((each) => join(each.parentPath, each.name));
  const stats = await Promise.all(paths.map((path) => lstat(path).catch(() => undefined)));
  return paths.flatMap((path, index) => {
    const each = stats[index];
    return each ? [{ path, bytes: each.size, mtimeMs: each.mtimeMs, isFile: true }] : [];
  });
}
