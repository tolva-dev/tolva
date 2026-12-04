import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ProcessInput, ProcessOutput } from '@tolva/agents';
import type { ToolRequirement } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import type { GitTree } from '../git/tree.ts';
import { memoryToolCache, type ToolCache } from './cache.ts';
import { localTools } from './source.ts';

const toy: ToolRequirement = {
  name: 'toy',
  version: '1.0.0',
  launcher: 'binary',
  run: ['scan', '{root}', '--out', '{output}/report.json'],
};

const tree: GitTree = {
  hash: async () => 'tree-1',
  checkout: async (dir) => writeFile(join(dir, 'main.py'), 'print(1)\n'),
  repository: '/repo',
  commit: async () => 'commit-1',
};

type Scan = (input: ProcessInput) => Promise<Partial<ProcessOutput>>;

/** A toy tool that reads the checkout, prints the file it saw, and writes a report. */
const scan: Scan = async ({ args }) => {
  const [, root = '', , out = ''] = args;
  const source = await readFile(join(root, 'main.py'), 'utf8');
  await writeFile(out, JSON.stringify({ file: join(root, 'main.py'), source }));
  return { stdout: `${root}/main.py\n`, exitCode: 1 };
};

function tools(
  options: { cache?: ToolCache; scan?: Scan; installed?: boolean; fetch?: boolean } = {},
) {
  const calls: ProcessInput[] = [];
  const run = async (input: ProcessInput): Promise<ProcessOutput> => {
    calls.push(input);
    const base = { stdout: '', stderr: '', exitCode: 0, timedOut: false };
    if (options.installed === false) return { ...base, exitCode: -2, stderr: 'ENOENT' };
    if (input.args[0] === '--version') return { ...base, stdout: 'toy 1.0.0' };
    return { ...base, ...(await (options.scan ?? scan)(input)) };
  };
  const cache = options.cache ?? memoryToolCache();
  const env = { PATH: '/usr/bin' };
  return {
    calls,
    source: localTools({
      tree,
      cache,
      env,
      fetch: options.fetch ?? false,
      run,
      timeoutMs: 5_000,
    }),
  };
}

describe('localTools', () => {
  it('runs the tool in a checkout of the tree, from a scratch directory, with a timeout', async () => {
    const { calls, source } = tools();
    const output = await source.run(toy);
    expect(output.exitCode).toBe(1);
    expect(output.stdout).toBe('main.py\n');
    expect(output.files).toEqual(
      new Map([['report.json', JSON.stringify({ file: 'main.py', source: 'print(1)\n' })]]),
    );
    const call = calls.find((input) => input.args[0] === 'scan');
    expect(call).toMatchObject({ command: 'toy', env: { PATH: '/usr/bin' }, timeoutMs: 5_000 });
    expect(call?.cwd).toBe(join(call?.args[1] ?? '', '..', 'output'));
  });

  it('runs identical tool runs of two commands at once only once', async () => {
    const cache = memoryToolCache();
    const [first, second] = [tools({ cache }), tools({ cache })];
    await Promise.all([first.source.run(toy), second.source.run(toy)]);
    const scans = [...first.calls, ...second.calls].filter((input) => input.args[0] === 'scan');
    expect(scans).toHaveLength(1);
  });

  it('reuses the output cached for the same tool and tree', async () => {
    const cache = memoryToolCache();
    await tools({ cache }).source.run(toy);
    const again = tools({ cache });
    expect((await again.source.run(toy)).stdout).toBe('main.py\n');
    expect(again.calls.map((input) => input.args[0])).toEqual(['--version']);
  });

  it('writes the generated files outside the checkout and runs each invocation once', async () => {
    const configured = { ...toy, run: ['scan', '{root}', '--config', '{input}/c.json'] };
    const read: Scan = async ({ args }) => ({ stdout: await readFile(args[3] ?? '', 'utf8') });
    const { calls, source } = tools({ scan: read });
    const [plain, withConfig] = await Promise.all([
      source.run({ ...configured, files: { 'c.json': 'plain' } }),
      source.run({ ...configured, files: { 'c.json': 'strict' } }),
    ]);
    expect([plain.stdout, withConfig.stdout]).toEqual(['plain', 'strict']);
    const [, root = '', , config = ''] =
      calls.find((input) => input.args[0] === 'scan')?.args ?? [];
    expect(config.startsWith(root)).toBe(false);
  });

  it('starts a binary tool in the checkout when it asks to', async () => {
    const { calls, source } = tools();
    await source.run({ ...toy, cwd: 'root' });
    const call = calls.find((input) => input.args[0] === 'scan');
    expect(call?.cwd).toBe(call?.args[1]);
  });

  it.each([
    [false, { PATH: '/usr/bin', GOTOOLCHAIN: 'local', GOPROXY: 'off' }],
    [true, { PATH: '/usr/bin', GOTOOLCHAIN: 'local' }],
  ])('runs with the tool’s env, offline unless fetching is %s', async (fetch, expected) => {
    const { calls, source } = tools({ fetch });
    const go = { ...toy, env: { GOTOOLCHAIN: 'local' }, offlineEnv: { GOPROXY: 'off' } };
    await source.run(go);
    expect(calls.find((input) => input.args[0] === 'scan')?.env).toEqual(expected);
  });

  it('keeps what a failing tool logged, checkout paths relative, and only then', async () => {
    const fails: Scan = async ({ args }) => ({ exitCode: 3, stderr: `${args[1]}/go.mod: too new` });
    expect((await tools({ scan: fails }).source.run(toy)).stderr).toBe('go.mod: too new');
    const passes: Scan = async () => ({ exitCode: 0, stderr: 'progress' });
    expect((await tools({ scan: passes }).source.run(toy)).stderr).toBeUndefined();
  });

  it('refuses to start a launched tool in the checkout', async () => {
    const { source } = tools();
    await expect(source.run({ ...toy, launcher: 'uvx', cwd: 'root' })).rejects.toThrow(
      'toy 1.0.0 cannot start in the checkout: only binary tools can',
    );
  });

  it('names why a tool cannot run, and refuses to run it', async () => {
    const { source } = tools({ installed: false });
    expect(await source.missing(toy)).toBe('toy 1.0.0 is not installed');
    await expect(source.run(toy)).rejects.toThrow('toy 1.0.0 is not installed');
  });

  it('fails a run that timed out and does not cache it', async () => {
    const cache = memoryToolCache();
    const { source } = tools({ cache, scan: async () => ({ exitCode: null, timedOut: true }) });
    await expect(source.run(toy)).rejects.toThrow('toy 1.0.0 timed out after 5s');
    expect(await cache.get(toy, 'tree-1')).toBeUndefined();
  });
});
