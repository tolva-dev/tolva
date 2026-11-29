import { mkdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { git } from '../../git.ts';

export function cloneRoot(env: Record<string, string | undefined>, home: string): string {
  return join(env.XDG_CACHE_HOME ?? join(home, '.cache'), 'tolva', 'clones');
}

export async function ensureClone(
  root: string,
  slug: string,
  url = `https://github.com/${slug}.git`,
): Promise<string> {
  const path = join(root, slug);
  const exists = await stat(join(path, '.git')).then(
    () => true,
    () => false,
  );
  if (!exists) {
    await mkdir(dirname(path), { recursive: true });
    await git(dirname(path), ['clone', '--quiet', url, path]);
  }
  await git(path, ['fetch', '--quiet', 'origin']);
  await git(path, ['reset', '--quiet', '--hard', 'origin/HEAD']);
  return path;
}
