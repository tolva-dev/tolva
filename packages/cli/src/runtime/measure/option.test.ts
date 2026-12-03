import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { writeFiles } from '../git/git.fixtures.ts';
import { bundleArtifactSource } from './option.ts';

const manifest = {
  ...{ version: 1, tolva: '0', commit: 'c', tree: 't', dirty: false },
  ...{ producers: [], artifacts: [] },
};

describe('bundleArtifactSource', () => {
  it('takes the bundle’s artifacts first, then those of --artifacts other jobs produced', async () => {
    const cwd = await mkdtemp(join(tmpdir(), 'tolva-bundle-'));
    await writeFiles(cwd, {
      'bundle/tolva-measure.json': JSON.stringify(manifest),
      'bundle/tolva-tests/junit.xml': 'bundled',
      'other/tolva-tests/junit.xml': 'other',
      'other/tolva-bench/bench.json': '{}',
    });
    const values = { bundle: 'bundle', artifacts: 'other' };
    const source = await bundleArtifactSource({ cwd, values });
    expect(Object.fromEntries((await source?.get('tolva-tests')) ?? [])).toEqual({
      'junit.xml': 'bundled',
    });
    expect(Object.fromEntries((await source?.get('tolva-bench')) ?? [])).toEqual({
      'bench.json': '{}',
    });
  });

  it('refuses a directory without a bundle, and is nothing without --bundle', async () => {
    const cwd = await mkdtemp(join(tmpdir(), 'tolva-bundle-'));
    await expect(bundleArtifactSource({ cwd, values: { bundle: 'none' } })).rejects.toThrow(
      'holds no tolva-measure.json',
    );
    expect(await bundleArtifactSource({ cwd, values: {} })).toBeUndefined();
  });
});
