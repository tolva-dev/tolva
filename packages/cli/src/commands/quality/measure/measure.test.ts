import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { BundleManifest, Module } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { repositoryWithRemote, writeFiles } from '../../../runtime/git/git.fixtures.ts';
import { recordingTools, toy, toyModule } from '../../../runtime/tools/tools.fixtures.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { checkCommand } from '../check/index.ts';
import { measureCommand } from './index.ts';

const junit =
  '<testsuites><testsuite name="s" tests="1"><testcase name="t"/></testsuite></testsuites>';

/** The toy module, run only where the tests artifact was collected. */
const testedToy: Module = { ...toyModule, requires: { artifacts: ['tolva-tests'], tools: [toy] } };

async function measured(
  module = toyModule,
  given: Record<string, string> = { 'tolva-tests/junit.xml': junit },
) {
  const { root } = await repositoryWithRemote({ 'src/a.ts': 'export const a = 1;\n' });
  const files = Object.entries(given).map(([path, text]) => [`../given/${path}`, text]);
  await writeFiles(root, { ...Object.fromEntries(files), '../given/.keep': '' });
  const { system, calls } = recordingTools();
  const io = fakeIo({}, { cwd: root, system });
  const argv = ['measure', '--json', '--ci', '--out', '../bundle', '--artifacts', '../given'];
  const code = await run(argv, [measureCommand([module])] as never, io);
  const out = join(root, '..', 'bundle');
  const manifest = JSON.parse(await readFile(join(out, 'tolva-measure.json'), 'utf8'));
  return { root, out, code, calls, manifest: manifest as BundleManifest };
}

describe('quality:measure', () => {
  it('writes the bundle: collected reports, tool runs, and the manifest with digests', async () => {
    const { code, manifest, calls } = await measured();
    expect(code).toBe(0);
    expect(manifest).toMatchObject({ version: 1, dirty: false });
    expect(manifest.producers).toContainEqual(
      expect.objectContaining({ id: 'tests', status: 'ran', source: '--artifacts' }),
    );
    expect(manifest.producers).toContainEqual(
      expect.objectContaining({ id: 'coverage', status: 'skipped', side: 'repository' }),
    );
    expect(manifest.producers).toContainEqual(
      expect.objectContaining({ id: 'toy', version: '1.2.3', status: 'ran', side: 'tolva' }),
    );
    expect(manifest.artifacts.map((artifact) => artifact.name).toSorted()).toEqual([
      'tolva-tests',
      'tolva-tools',
    ]);
    expect(calls.flatMap((call) => call.runs)).toContain('toy 1.2.3');
    expect(manifest.producers).toContainEqual(
      expect.objectContaining({ id: 'tolva-metrics:api', side: 'tolva', status: 'ran' }),
    );
  });

  it.each([
    ['ran', { 'tolva-tests/junit.xml': junit }],
    ['skipped', {}],
  ])('has a module that needs a collected artifact %s', async (status, given) => {
    const { manifest } = await measured(testedToy, given);
    expect(manifest.producers).toContainEqual(expect.objectContaining({ id: 'toy', status }));
  });

  it('lets quality:check read the bundle where the tool is not installed', async () => {
    const { root, out } = await measured();
    const io = fakeIo({}, { cwd: root });
    const command = checkCommand([toyModule], {
      workingTree: nodeFileSystem,
      revision: async () => {
        throw new Error('no base');
      },
      history: async () => [],
    });
    const code = await run(['check', '--json', '--bundle', out], [command] as never, io);
    const report = JSON.parse(io.out.join('\n')).result;
    expect(code).toBe(0);
    const indicators = report.aspects.flatMap(
      (aspect: { indicators: unknown[] }) => aspect.indicators,
    );
    expect(indicators).toContainEqual(expect.objectContaining({ id: 'toy/line', value: 1 }));
  });
});
