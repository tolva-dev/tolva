import { matchesGlob } from 'node:path';

const lockfiles = new Set([
  'pnpm-lock.yaml',
  'package-lock.json',
  'yarn.lock',
  'Cargo.lock',
  'Gemfile.lock',
  'composer.lock',
  'poetry.lock',
  'uv.lock',
  'go.sum',
  'Package.resolved',
]);

/**
 * Paths people do not write: lockfiles by name, and files `.gitattributes` marks `linguist-generated`.
 * The attributes come from the base branch, so a change cannot exempt its own files.
 */
export function generatedPaths(gitattributes: string | undefined): (path: string) => boolean {
  const patterns = (gitattributes ?? '')
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
    .filter(
      ([pattern, ...attributes]) =>
        pattern && !pattern.startsWith('#') && attributes.some(isGenerated),
    )
    .map(([pattern = '']) => pattern);
  return (path) =>
    lockfiles.has(path.split('/').at(-1) ?? path) ||
    patterns.some((pattern) => matches(path, pattern));
}

function isGenerated(attribute: string): boolean {
  return attribute === 'linguist-generated' || attribute === 'linguist-generated=true';
}

/** gitattributes patterns without a slash match a file name anywhere; others match from the root. */
function matches(path: string, pattern: string): boolean {
  if (!pattern.includes('/')) return matchesGlob(path.split('/').at(-1) ?? path, pattern);
  return matchesGlob(path, pattern.replace(/^\//, ''));
}
