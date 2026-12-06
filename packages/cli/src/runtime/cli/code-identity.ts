import { createHash } from 'node:crypto';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

let identity: Promise<string> | undefined;

/**
 * Names the code this process runs, so what it measured is never reused by other code: the bundle's
 * path, size, and modification time, or, run from source, those of every TypeScript file in the
 * workspace's packages but tests. Computed once per process.
 */
export function codeIdentity(): Promise<string> {
  identity ??= identityOf(fileURLToPath(import.meta.url));
  return identity;
}

export async function identityOf(self: string): Promise<string> {
  const files = self.endsWith('.ts') ? await sourceFiles(packagesOf(self)) : [self];
  const stats = await Promise.all(files.map((file) => stat(file)));
  const entries = files.map((file, index) => [file, stats[index]?.size, stats[index]?.mtimeMs]);
  return digest([process.version, entries]);
}

/** `packages/` of the workspace this file is in: `packages/cli/src/runtime/cli/`. */
function packagesOf(self: string): string {
  return join(self, '..', '..', '..', '..', '..');
}

async function sourceFiles(root: string): Promise<string[]> {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && isSource(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((path) => !path.includes('/node_modules/'))
    .sort();
}

function isSource(name: string): boolean {
  return name.endsWith('.ts') && !name.endsWith('.test.ts');
}

function digest(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}
