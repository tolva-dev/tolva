import { noTools, type ToolRequirement } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import type { GitTree } from '../git/tree.ts';
import { entryOutputs, entryPath, entryText } from './bundle-entries.ts';
import { bundleOfFiles } from './bundle.ts';
import { bundledTools } from './bundled-tools.ts';

const toy: ToolRequirement = { name: 'toy', version: '1.0.0', launcher: 'binary', run: ['{root}'] };
const history: ToolRequirement = { ...toy, run: ['{repository}', '{revision}'] };
const output = { exitCode: 0, stdout: 'from the bundle', files: new Map([['r.json', '{}']]) };
const manifest = {
  ...{ version: 1, tolva: '0', commit: 'c1', tree: 't1', dirty: false },
  ...{ producers: [], artifacts: [] },
};
const files = new Map([
  ['tolva-measure.json', JSON.stringify(manifest)],
  [`tolva-tools/${entryPath(toy)}`, entryText({ tool: toy, output, durationMs: 1 })],
  ['tolva-tests/junit.xml', '<testsuites/>'],
]);
const bundle = Promise.resolve(bundleOfFiles(files));
const treeAt = (commit: string, tree: string): GitTree => ({
  hash: async () => tree,
  commit: async () => commit,
  checkout: async () => undefined,
  repository: '/repo',
});

describe('bundledTools', () => {
  it('answers a run of the same tree from the bundle, and counts its tools as there', async () => {
    const tools = bundledTools(noTools, { bundle, trusted: true }, treeAt('c2', 't1'));
    expect(await tools.missing(toy)).toBeUndefined();
    expect((await tools.run(toy)).stdout).toBe('from the bundle');
  });

  it('keeps the tool missing unless the bundle is trusted', async () => {
    const tools = bundledTools(noTools, { bundle, trusted: false }, treeAt('c1', 't1'));
    expect(await tools.missing(toy)).toBe('no tool runner');
    expect((await tools.run(toy)).stdout).toBe('from the bundle');
  });

  it('runs the tool itself at another tree, or for history at another commit', async () => {
    const elsewhere = bundledTools(noTools, { bundle, trusted: true }, treeAt('c1', 't2'));
    await expect(elsewhere.run(toy)).rejects.toThrow('cannot run without a tool runner');
    const here = bundledTools(noTools, { bundle, trusted: true }, treeAt('c2', 't1'));
    await expect(here.run(history)).rejects.toThrow('cannot run without a tool runner');
  });
});

describe('bundle files', () => {
  it('reads the artifacts under their names and drops unreadable tool entries', async () => {
    const read = bundleOfFiles(files);
    expect(await read?.artifacts.get('tolva-tests')).toEqual(
      new Map([['junit.xml', '<testsuites/>']]),
    );
    expect(await read?.artifacts.get('tolva-coverage')).toBeUndefined();
    expect(
      entryOutputs(
        new Map([
          ['x.json', '{'],
          ['y.json', '{}'],
        ]),
      ).size,
    ).toBe(0);
  });

  it('is no bundle without a manifest', () => {
    expect(bundleOfFiles(new Map())).toBeUndefined();
  });
});
