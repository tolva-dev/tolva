import { mkdir, utimes, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { temporaryDirectory } from '../temporary.fixtures.ts';

export const day = 86_400_000;
export const now = Date.parse('2026-12-01T00:00:00Z');

/** A machine of its own under a temp directory removed after the test: cache, state, and temp roots. */
export async function machine() {
  const root = await temporaryDirectory('storage-test-');
  const env = {
    XDG_CACHE_HOME: join(root, 'cache'),
    XDG_STATE_HOME: join(root, 'state'),
    TOLVA_TMP: join(root, 'tmp'),
  };
  return { root, env, home: root };
}

/** Writes `bytes` bytes at `path`, last written `ageDays` before `now`. */
export async function file(path: string, bytes: number, ageDays = 0): Promise<string> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, 'x'.repeat(bytes));
  await age(path, ageDays);
  return path;
}

export async function age(path: string, ageDays: number): Promise<void> {
  const time = new Date(now - ageDays * day);
  await utimes(path, time, time);
}
