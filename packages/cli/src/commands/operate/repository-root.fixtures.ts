import { execFileSync } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { temporaryDirectory } from '@tolva/runtime/temporary.fixtures.ts';

/** A cache directory holding an empty daemon clone of `repo`, and its path. */
export async function daemonClone(repo: string) {
  const cache = await temporaryDirectory('tolva-cache-');
  const root = join(cache, 'tolva', 'clones', repo);
  await mkdir(root, { recursive: true });
  execFileSync('git', ['init', '-q', root]);
  return { env: { XDG_CACHE_HOME: cache }, root };
}
