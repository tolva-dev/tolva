import { useTempDirs } from '@tolva/agents';
import { installCleanup, tempDir } from './temp.ts';
import { sweepTempBase } from './temp-sweep.ts';

/**
 * At process start: every temporary directory, the agents' included, goes under this process's
 * run directory, which is removed on exit; run directories crashed processes left are removed.
 */
export async function prepareTempRoot(): Promise<void> {
  useTempDirs(tempDir);
  installCleanup();
  await sweepTempBase().catch(() => []);
}
