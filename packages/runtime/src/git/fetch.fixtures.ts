import { existsSync } from 'node:fs';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { git } from './git.ts';
import { fetchOrigin } from './fetch.ts';

/**
 * One process's fetch of its pull request head and the base, as `stage:verify` makes it: it says
 * it is ready in `gate`, then waits there for the go, so every process fetches at the same moment
 * however long each took to start.
 */
export async function fetchPull(
  root: string,
  locked: boolean,
  gate: string,
  index: number,
): Promise<void> {
  await writeFile(join(gate, `ready-${index}`), '');
  await until(async () => existsSync(join(gate, 'go')));
  const refspecs = [`+refs/heads/b${index}:refs/tolva/pull/${index}`, 'main'];
  if (locked) await fetchOrigin(root, refspecs);
  else await git(root, ['fetch', '--quiet', 'origin', ...refspecs]);
}

/** A new gate directory for `count` processes, and a wait until every one of them is ready. */
export async function startGate(dir: string, count: number) {
  await mkdir(dir);
  const ready = async () => (await readdir(dir)).length === count;
  return { allReady: () => until(ready), open: () => writeFile(join(dir, 'go'), '') };
}

async function until(done: () => Promise<boolean>): Promise<void> {
  while (!(await done())) await new Promise((resolve) => setTimeout(resolve, 10));
}
