import { readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** How deep a verification's recordings sit: `<owner>/<name>/<subject>/<version>`. */
const depth = 4;

/**
 * Removes the recordings of each verification last written before `before` (epoch ms), the way
 * the run log's retention shrinks old events; returns how many went. A missing root is empty.
 */
export function pruneRecordings(root: string, before: number): number {
  const stale = versionDirs(root, depth).filter((dir) => statSync(dir).mtimeMs < before);
  stale.forEach((dir) => rmSync(dir, { recursive: true, force: true }));
  return stale.length;
}

function versionDirs(dir: string, levels: number): string[] {
  if (levels === 0) return [dir];
  return subdirectories(dir).flatMap((child) => versionDirs(child, levels - 1));
}

function subdirectories(dir: string): string[] {
  try {
    const entries = readdirSync(dir, { withFileTypes: true });
    return entries.filter((entry) => entry.isDirectory()).map((entry) => join(dir, entry.name));
  } catch {
    return [];
  }
}
