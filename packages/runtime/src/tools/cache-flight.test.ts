import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { concurrently } from '../locks/processes.fixtures.ts';
import { temporaryDirectory } from '../temporary.fixtures.ts';
import { fileToolCache, memoryToolCache } from './cache.ts';
import { toy } from './cache-flight.fixtures.ts';

const made = (stdout: string) => ({ exitCode: 0, stdout, files: new Map<string, string>() });

describe('single-flight tool runs', () => {
  it('runs an entry once for concurrent callers in one process', async () => {
    const dir = await temporaryDirectory('tolva-cache-');
    let runs = 0;
    const make = async () => (
      await new Promise((r) => setTimeout(r, 20)),
      made(String((runs += 1)))
    );
    const outputs = await Promise.all([
      fileToolCache(dir).once(toy, 'tree', make),
      fileToolCache(dir).once(toy, 'tree', make),
    ]);
    expect(runs).toBe(1);
    expect(outputs.map((each) => each.stdout)).toEqual(['1', '1']);
    expect((await fileToolCache(dir).once(toy, 'tree', make)).stdout).toBe('1');
    const memory = memoryToolCache();
    await Promise.all([memory.once(toy, 't', make), memory.once(toy, 't', make)]);
    expect(runs).toBe(2);
  });

  it('runs an entry once for identical runs in concurrent processes', async () => {
    const dir = await temporaryDirectory('tolva-cache-');
    const module = new URL('./cache-flight.fixtures.ts', import.meta.url);
    const exits = await concurrently(6, module, 'runToy', [dir, Date.now() + 1_500]);
    expect(exits.filter((each) => each.code !== 0).map((each) => each.stderr)).toEqual([]);
    expect((await readFile(join(dir, 'runs'), 'utf8')).trim().split('\n')).toHaveLength(1);
    const files = await readdir(join(dir, 'cache'), { recursive: true });
    expect(files.filter((file) => /\.(lock|tmp)$/.test(file))).toEqual([]);
  }, 30_000);

  it('runs again after a failed run and caches nothing of it', async () => {
    const dir = await temporaryDirectory('tolva-cache-');
    const cache = fileToolCache(dir);
    await expect(
      cache.once(toy, 'tree', () => Promise.reject(new Error('boom'))),
    ).rejects.toThrow();
    expect(await cache.get(toy, 'tree')).toBeUndefined();
    expect((await cache.once(toy, 'tree', async () => made('ok'))).stdout).toBe('ok');
    expect(existsSync(join(dir, 'toy'))).toBe(true);
  });
});
