import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, vi } from 'vitest';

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

/**
 * The run directory `tempDir` makes goes when its process exits, but the runner kills a worker
 * without an exit, and the cleanup on its signal steps aside when an earlier file left another
 * handler of it; so each file removes it when done, as the process would.
 */
afterAll(removeTempDirs);

/** The actual module, even in a file that mocks it, since a module it imports may use it. */
async function removeTempDirs(): Promise<void> {
  type Temp = typeof import('../packages/runtime/src/storage/temp.ts');
  const temp = await vi.importActual<Temp>('../packages/runtime/src/storage/temp.ts');
  temp.removeTempDirs();
}
