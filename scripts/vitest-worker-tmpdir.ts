import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Vitest setup file: each worker process gets its own directory under the run's temporary one, so
 * what tolva shares machine-wide there (subject locks, the temp base) is shared only within one
 * test file, never between files running at once. The run's guard removes it once it is empty and
 * names whatever a test left in it.
 */
const run = process.env.TMPDIR;
if (run && !process.env.TOLVA_TEST_WORKER_TMPDIR) {
  const dir = join(run, `worker-${process.pid}`);
  mkdirSync(dir, { recursive: true });
  ['TMPDIR', 'TMP', 'TEMP', 'TOLVA_TEST_WORKER_TMPDIR'].forEach(
    (name) => (process.env[name] = dir),
  );
}
