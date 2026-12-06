import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ToolRequirement } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { fileToolCache, memoryToolCache, type Clock, type ToolCache } from './cache.ts';
import { temporaryDirectory } from '../temporary.fixtures.ts';

const day = 24 * 60 * 60_000;
const toy: ToolRequirement = { name: 'toy', version: '1.0.0', launcher: 'binary', run: ['{root}'] };
const scanner: ToolRequirement = { ...toy, name: 'scanner', cacheTtlMs: day };
const output = { exitCode: 0, stdout: 'ok', files: new Map([['a.json', '{}']]) };

const caches: [string, (now: Clock) => Promise<ToolCache>][] = [
  ['file', async (now) => fileToolCache(await scratch(), now)],
  ['memory', async (now) => memoryToolCache(now)],
];

describe('tool cache expiry', () => {
  it.each(caches)('%s: keeps an entry until its lifetime passes', async (_, make) => {
    const clock = fakeClock();
    const cache = await make(clock.now);
    await cache.set(scanner, 'tree-1', output);
    clock.advance(day - 1);
    expect(await cache.get(scanner, 'tree-1')).toEqual(output);
    clock.advance(1);
    expect(await cache.get(scanner, 'tree-1')).toBeUndefined();
  });

  it.each(caches)('%s: never expires an entry of a tool without a lifetime', async (_, make) => {
    const clock = fakeClock();
    const cache = await make(clock.now);
    await cache.set(toy, 'tree-1', output);
    clock.advance(365 * day);
    expect(await cache.get(toy, 'tree-1')).toEqual(output);
  });

  it('treats an entry without a write time as expired for a tool with a lifetime', async () => {
    const dir = await scratch();
    const cache = fileToolCache(dir);
    await cache.set(scanner, 'tree-1', output);
    const [entry = ''] = await readdir(join(dir, 'scanner', '1.0.0'));
    const legacy = { exitCode: 0, stdout: 'ok', files: [['a.json', '{}']] };
    await writeFile(join(dir, 'scanner', '1.0.0', entry), JSON.stringify(legacy));
    expect(await cache.get(scanner, 'tree-1')).toBeUndefined();
    expect(await cache.get({ ...toy, name: 'scanner' }, 'tree-1')).toEqual(output);
  });
});

function fakeClock() {
  let time = 1_700_000_000_000;
  return { now: () => time, advance: (ms: number) => void (time += ms) };
}

function scratch(): Promise<string> {
  return temporaryDirectory('tolva-cache-');
}
