import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** A cache directory holding an empty daemon clone of `repo`, and its path. */
export async function daemonClone(repo: string) {
  const cache = await mkdtemp(join(tmpdir(), 'tolva-cache-'));
  const root = join(cache, 'tolva', 'clones', repo);
  await mkdir(root, { recursive: true });
  execFileSync('git', ['init', '-q', root]);
  return { env: { XDG_CACHE_HOME: cache }, root };
}
