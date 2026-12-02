import { readdir } from 'node:fs/promises';
import type { ProcessInput, ProcessOutput } from '@tolva/agents';
import type { ToolRequirement } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import type { GitTree } from '../git/tree.ts';
import { memoryToolCache } from './cache.ts';
import { localTools } from './source.ts';

const history: ToolRequirement = {
  name: 'toy',
  version: '1.0.0',
  launcher: 'binary',
  run: ['history', '--root', '{repository}', '--rev', '{revision}'],
};

function treeAt(commit: string): GitTree & { checkouts: number } {
  const tree = {
    checkouts: 0,
    hash: async () => 'tree-1',
    checkout: async () => void (tree.checkouts += 1),
    repository: '/repo',
    commit: async () => commit,
  };
  return tree;
}

function source(tree: GitTree, cache = memoryToolCache()) {
  const calls: ProcessInput[] = [];
  const run = async (input: ProcessInput): Promise<ProcessOutput> => {
    calls.push(input);
    const stdout = input.args[0] === '--version' ? 'toy 1.0.0' : input.args.join(' ');
    return { stdout, stderr: '', exitCode: 0, timedOut: false };
  };
  return { calls, tools: localTools({ tree, cache, env: {}, fetch: false, run }) };
}

describe('localTools for a tool that reads history', () => {
  it('passes the repository and the commit, without a checkout', async () => {
    const tree = treeAt('c1');
    const { tools, calls } = source(tree);
    expect((await tools.run(history)).stdout).toBe('history --root /repo --rev c1');
    expect(tree.checkouts).toBe(0);
    const cwd = calls.find((call) => call.args[0] === 'history')?.cwd ?? '';
    expect(await readdir(cwd).catch(() => 'removed')).toBe('removed');
  });

  it('caches by the commit, not the tree', async () => {
    const cache = memoryToolCache();
    await source(treeAt('c1'), cache).tools.run(history);
    const same = source(treeAt('c1'), cache);
    await same.tools.run(history);
    expect(same.calls.map((call) => call.args[0])).toEqual(['--version']);
    const other = source(treeAt('c2'), cache);
    expect((await other.tools.run(history)).stdout).toBe('history --root /repo --rev c2');
  });
});
