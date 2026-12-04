import { appendFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ToolRequirement } from '@tolva/core';
import { fileToolCache } from './cache.ts';

export const toy: ToolRequirement = {
  name: 'toy',
  version: '1.0.0',
  launcher: 'binary',
  run: ['{root}'],
};

/** One process asking the shared cache for the toy's output at `startAt`; each run is logged. */
export async function runToy(dir: string, startAt: number, index: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, Math.max(0, startAt - Date.now())));
  await fileToolCache(join(dir, 'cache')).once(toy, 'tree', async () => {
    await appendFile(join(dir, 'runs'), `${index}\n`);
    await new Promise((resolve) => setTimeout(resolve, 200));
    return { exitCode: 0, stdout: String(index), files: new Map() };
  });
}
