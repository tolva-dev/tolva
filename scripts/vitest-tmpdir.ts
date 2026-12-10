import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Vitest global setup: every run gets its own temporary directory, so whatever a test or fixture
 * leaves behind there is removed when the run ends instead of piling up in the system's. Leftovers
 * fail the run; `TOLVA_TEST_TMPDIR_STRICT=0` only reports them.
 */
export default function setup(): () => void {
  const dir = mkdtempSync(join(tmpdir(), 'tolva-test-'));
  ['TMPDIR', 'TMP', 'TEMP'].forEach((name) => (process.env[name] = dir));
  return () => guardLeftovers(dir, process.env.TOLVA_TEST_TMPDIR_STRICT !== '0');
}

/** Removes the run directory, then fails (strict) or warns naming whatever tests left in it. */
export function guardLeftovers(dir: string, strict: boolean): void {
  const message = removeReporting(dir);
  if (message && strict) throw new Error(message);
  if (message) console.warn(message);
}

/**
 * Removes the directory and describes the entries it still held, if any; a worker's own directory
 * counts by the files it holds, so empty directories there (a temp base whose cleanup a killed
 * worker never ran) are no leftover.
 */
export function removeReporting(dir: string): string | undefined {
  const left = readdirSync(dir)
    .flatMap((entry) => entriesOf(dir, entry))
    .sort();
  const message = left.length > 0 ? leftoverMessage(dir, left) : undefined;
  rmSync(dir, { recursive: true, force: true });
  return message;
}

function entriesOf(dir: string, entry: string): string[] {
  if (!entry.startsWith('worker-')) return [entry];
  const worker = join(dir, entry);
  return readdirSync(worker)
    .filter((inner) => !emptyTree(join(worker, inner)))
    .map((inner) => `${entry}/${inner}`);
}

function emptyTree(path: string): boolean {
  if (!statSync(path).isDirectory()) return false;
  return readdirSync(path).every((inner) => emptyTree(join(path, inner)));
}

/** The files under a path, relative to it; a file itself has none. */
function filesUnder(path: string): string[] {
  if (!statSync(path).isDirectory()) return [];
  return readdirSync(path, { recursive: true, encoding: 'utf8' })
    .filter((inner) => !statSync(join(path, inner)).isDirectory())
    .sort();
}

function describeEntry(dir: string, entry: string): string[] {
  const files = filesUnder(join(dir, entry));
  const shown = files.slice(0, 5).map((file) => `    ${file}`);
  const more = files.length > shown.length ? [`    … and ${files.length - shown.length} more`] : [];
  return [`  ${entry}`, ...shown, ...more];
}

function leftoverMessage(dir: string, left: string[]): string {
  const shown = left.slice(0, 20).flatMap((entry) => describeEntry(dir, entry));
  const more = left.length > shown.length ? [`  … and ${left.length - shown.length} more`] : [];
  return [`tests left ${left.length} entries in ${dir}:`, ...shown, ...more].join('\n');
}
