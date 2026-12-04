import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Vitest global setup: every run gets its own temporary directory, so whatever a test or fixture
 * leaves behind there is removed when the run ends instead of piling up in the system's.
 */
export default function setup(): () => void {
  const dir = mkdtempSync(join(tmpdir(), 'tolva-test-'));
  ['TMPDIR', 'TMP', 'TEMP'].forEach((name) => (process.env[name] = dir));
  return () => rmSync(dir, { recursive: true, force: true });
}
