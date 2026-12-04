import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Vitest global setup: every run gets its own temporary directory, so whatever a test or fixture
 * leaves behind there is removed when the run ends instead of piling up in the system's. Leftovers
 * are reported, and fail the run under `TOLVA_TEST_TMPDIR_STRICT=1`.
 */
export default function setup(): () => void {
  const dir = mkdtempSync(join(tmpdir(), 'tolva-test-'));
  ['TMPDIR', 'TMP', 'TEMP'].forEach((name) => (process.env[name] = dir));
  return () => guardLeftovers(dir, process.env.TOLVA_TEST_TMPDIR_STRICT === '1');
}

/** Removes the run directory, then fails (strict) or warns naming whatever tests left in it. */
export function guardLeftovers(dir: string, strict: boolean): void {
  const message = removeReporting(dir);
  if (message && strict) throw new Error(message);
  if (message) console.warn(message);
}

/** Removes the directory and describes the entries it still held, if any. */
export function removeReporting(dir: string): string | undefined {
  const left = readdirSync(dir).sort();
  rmSync(dir, { recursive: true, force: true });
  return left.length > 0 ? leftoverMessage(dir, left) : undefined;
}

function leftoverMessage(dir: string, left: string[]): string {
  const shown = left.slice(0, 20).map((entry) => `  ${entry}`);
  const more = left.length > shown.length ? [`  … and ${left.length - shown.length} more`] : [];
  return [`tests left ${left.length} entries in ${dir}:`, ...shown, ...more].join('\n');
}
