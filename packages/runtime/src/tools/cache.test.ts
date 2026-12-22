import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ToolRequirement } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { fileToolCache, toolCacheDir } from './cache.ts';
import { temporaryDirectory } from '../temporary.fixtures.ts';

const toy: ToolRequirement = { name: 'toy', version: '1.0.0', launcher: 'binary', run: ['{root}'] };
const output = { exitCode: 0, stdout: 'ok', files: new Map([['a.json', '{}']]) };

describe('fileToolCache', () => {
  it('keeps outputs by tool, version, invocation, and tree', async () => {
    const cache = fileToolCache(await temporaryDirectory('tolva-cache-'));
    await cache.set(toy, 'tree-1', output);
    expect(await cache.get(toy, 'tree-1')).toEqual(output);
    expect(await cache.get(toy, 'tree-2')).toBeUndefined();
    expect(await cache.get({ ...toy, version: '1.0.1' }, 'tree-1')).toBeUndefined();
    expect(await cache.get({ ...toy, run: ['-v', '{root}'] }, 'tree-1')).toBeUndefined();
    expect(await cache.get({ ...toy, files: { 'a.json': '{}' } }, 'tree-1')).toBeUndefined();
    expect(await cache.get({ ...toy, cwd: 'root' }, 'tree-1')).toBeUndefined();
    expect(await cache.get({ ...toy, env: { GOPROXY: 'off' } }, 'tree-1')).toBeUndefined();
  });

  it('keeps what a failing run logged', async () => {
    const cache = fileToolCache(await temporaryDirectory('tolva-cache-'));
    const failed = { exitCode: 3, stdout: '', stderr: 'too new', files: new Map() };
    await cache.set(toy, 'tree-1', failed);
    expect(await cache.get(toy, 'tree-1')).toEqual(failed);
  });

  it('treats an unreadable entry as a miss', async () => {
    const dir = await temporaryDirectory('tolva-cache-');
    const cache = fileToolCache(dir);
    await cache.set(toy, 'tree-1', output);
    const { readdir } = await import('node:fs/promises');
    const [entry = ''] = await readdir(join(dir, 'toy', '1.0.0'));
    await writeFile(join(dir, 'toy', '1.0.0', entry), 'not json');
    expect(await cache.get(toy, 'tree-1')).toBeUndefined();
  });
});

describe('toolCacheDir', () => {
  it.each([
    [{ XDG_CACHE_HOME: '/cache' }, '/cache/tolva/tools'],
    [{}, '/home/me/.cache/tolva/tools'],
  ])('%o → %s', (env, dir) => {
    expect(toolCacheDir(env, '/home/me')).toBe(dir);
  });
});
