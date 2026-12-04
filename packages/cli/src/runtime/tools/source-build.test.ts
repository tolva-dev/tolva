import { chmod, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ProcessInput, ProcessOutput } from '@tolva/agents';
import type { ToolRequirement } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import type { GitTree } from '../git/tree.ts';
import { memoryToolCache, type ToolCache } from './cache.ts';
import { localTools } from './source.ts';
import { temporaryDirectory } from '../temporary.fixtures.ts';

const toy: ToolRequirement = { name: 'toy', version: '1.0.0', launcher: 'binary', run: [] };

const tree: GitTree = {
  hash: async () => 'tree-1',
  checkout: async () => undefined,
  repository: '/repo',
  commit: async () => 'commit-1',
};

/** A PATH directory holding a `toy` executable with these bytes. */
async function pathWith(build: string): Promise<string> {
  const dir = await temporaryDirectory('tolva-build-');
  await writeFile(join(dir, 'toy'), build);
  await chmod(join(dir, 'toy'), 0o755);
  return dir;
}

/** How many times the tool itself ran, with the build on the PATH. */
async function scans(cache: ToolCache, build: string): Promise<number> {
  const calls: ProcessInput[] = [];
  const run = async (input: ProcessInput): Promise<ProcessOutput> => {
    calls.push(input);
    const stdout = input.args[0] === '--version' ? 'toy 1.0.0' : 'measured';
    return { stdout, stderr: '', exitCode: 0, timedOut: false };
  };
  const env = { PATH: await pathWith(build) };
  await localTools({ tree, cache, env, fetch: false, run }).run(toy);
  return calls.filter((input) => input.args[0] !== '--version').length;
}

describe('localTools across builds of one version', () => {
  it('reuses a cached run of the same build', async () => {
    const cache = memoryToolCache();
    expect([await scans(cache, 'build a'), await scans(cache, 'build a')]).toEqual([1, 0]);
  });

  it('runs another build of the same version again', async () => {
    const cache = memoryToolCache();
    expect([await scans(cache, 'build a'), await scans(cache, 'build b')]).toEqual([1, 1]);
  });
});
