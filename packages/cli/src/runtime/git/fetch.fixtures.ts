import { git } from './git.ts';
import { fetchOrigin } from './fetch.ts';

/**
 * One process's fetch of its pull request head and the base, as `stage:verify` makes it, started
 * at `startAt` so every process fetches at the same moment.
 */
export async function fetchPull(
  root: string,
  locked: boolean,
  startAt: number,
  index: number,
): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, Math.max(0, startAt - Date.now())));
  const refspecs = [`+refs/heads/b${index}:refs/tolva/pull/${index}`, 'main'];
  if (locked) await fetchOrigin(root, refspecs);
  else await git(root, ['fetch', '--quiet', 'origin', ...refspecs]);
}
