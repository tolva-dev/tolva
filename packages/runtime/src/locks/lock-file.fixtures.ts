import { appendFile } from 'node:fs/promises';
import { join } from 'node:path';
import { withLock } from './lock-file.ts';

/** A critical section other processes must not interleave with: enter, pause, leave. */
export async function enterSection(dir: string, index: number): Promise<void> {
  await withLock(
    join(dir, 'section.lock'),
    async () => {
      await appendFile(join(dir, 'log'), `enter ${index}\n`);
      await new Promise((resolve) => setTimeout(resolve, 20));
      await appendFile(join(dir, 'log'), `leave ${index}\n`);
    },
    { waitMs: 60_000, pollMs: 5 },
  );
}
