import { isAbsolute, join } from 'node:path';
import { withLock } from '../locks/lock-file.ts';
import { serialized } from '../locks/mutex.ts';
import { git } from './git.ts';

type Env = Record<string, string | undefined>;

/**
 * Set by the daemon on the commands it runs in a clone it fetched this pass: branches are already
 * fetched, so only refspecs mapping other refs (pull heads, tags) are fetched again.
 */
export const passFetchedVariable = 'TOLVA_PASS_FETCHED';

/** How long a ref update waits for another in the same clone. */
export const cloneLockWaitMs = 10 * 60_000;

export interface FetchOptions {
  env?: Env;
  tags?: boolean;
}

/**
 * Fetches from origin while holding the clone's ref lock, so concurrent fetches and ref updates in
 * one clone take turns instead of failing on git's ref locks; a failure is thrown, never swallowed.
 */
export async function fetchOrigin(
  root: string,
  refspecs: readonly string[],
  options: FetchOptions = {},
): Promise<void> {
  const wanted = options.env?.[passFetchedVariable] ? refspecs.filter(mapsRef) : refspecs;
  if (refspecs.length > 0 && wanted.length === 0 && !options.tags) return;
  const tags = options.tags ? ['--tags'] : [];
  await withCloneLock(root, () => git(root, ['fetch', '--quiet', ...tags, 'origin', ...wanted]));
}

/** Fetches like `fetchOrigin`; false when origin has no such ref, which is no error. */
export async function fetchIfPresent(
  root: string,
  refspecs: readonly string[],
  options: FetchOptions = {},
): Promise<boolean> {
  return fetchOrigin(root, refspecs, options).then(
    () => true,
    (error: unknown) => {
      if (/couldn't find remote ref/i.test(String(error))) return false;
      throw error;
    },
  );
}

/** Fetches the base branch and resolves it to its commit once, for callers to pass on. */
export async function baseCommit(root: string, base: string, env?: Env): Promise<string> {
  await fetchOrigin(root, [base], env ? { env } : {});
  return (await git(root, ['rev-parse', '--verify', `origin/${base}^{commit}`])).trim();
}

/** Runs `use` holding the clone's ref lock: in this process first, then against other processes. */
export async function withCloneLock<T>(root: string, use: () => Promise<T>): Promise<T> {
  const path = join(await commonDir(root), 'tolva-refs.lock');
  return serialized(path, () => withLock(path, use, { waitMs: cloneLockWaitMs, pollMs: 100 }));
}

async function commonDir(root: string): Promise<string> {
  const dir = (await git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir'])).trim();
  return isAbsolute(dir) ? dir : join(root, dir);
}

function mapsRef(refspec: string): boolean {
  return refspec.includes(':');
}
