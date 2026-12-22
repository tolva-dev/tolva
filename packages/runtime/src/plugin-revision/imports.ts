import { posix } from 'node:path';

/** The files a plugin file reaches by relative path: imports it needs, and assets it may read. */
export interface LocalReferences {
  required: string[];
  optional: string[];
}

const relative = String.raw`['"](\.\.?/[^'"]+)['"]`;
const requiredPatterns = [
  new RegExp(String.raw`\bfrom\s*${relative}`, 'g'),
  new RegExp(String.raw`\bimport\s*${relative}`, 'g'),
  new RegExp(String.raw`\bimport\s*\(\s*${relative}\s*[,)]`, 'g'),
  new RegExp(String.raw`\brequire\s*\(\s*${relative}\s*\)`, 'g'),
];
const optionalPatterns = [
  new RegExp(String.raw`\bnew\s+URL\s*\(\s*${relative}\s*,\s*import\.meta\.url`, 'g'),
];
const scripts = /\.[cm]?[jt]sx?$/;

/**
 * The relative references in the source of the file at `path`, as paths beside it. Only literal
 * specifiers are seen; a plugin that builds an import path at run time is not supported.
 */
export function localReferences(path: string, source: string): LocalReferences {
  if (!scripts.test(path)) return { required: [], optional: [] };
  const resolve = (specifier: string) => posix.join(posix.dirname(path), specifier);
  const found = (patterns: RegExp[]) =>
    [...new Set(patterns.flatMap((p) => [...source.matchAll(p)].map((m) => m[1] ?? '')))].map(
      resolve,
    );
  return { required: found(requiredPatterns), optional: found(optionalPatterns) };
}

/** Whether a normalized path leaves the directory it is relative to. */
export function escapes(path: string): boolean {
  return path === '..' || path.startsWith('../') || posix.isAbsolute(path);
}

/** The `package.json` paths of every directory from the file's up to the root, nearest first. */
export function manifestPaths(path: string): string[] {
  const dirs = posix
    .dirname(path)
    .split('/')
    .filter((part) => part !== '.');
  return dirs
    .map((_, index) => posix.join(...dirs.slice(0, dirs.length - index), 'package.json'))
    .concat('package.json');
}
