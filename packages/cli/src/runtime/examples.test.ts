import { join } from 'node:path';
import { runCheck, type Plugin, type TestCase } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { memoryFs } from './cli/io.fixtures.ts';
import { builtinPlugins } from './builtins/index.ts';
import { loadPlugin } from './plugins.ts';
import { registryOf } from './registry.ts';

const repository = join(import.meta.dirname, '..', '..', '..', '..');
const facts = { languages: [], packageManagers: [], testRunners: [], ci: [] };
const categories = [
  'check',
  'ecosystem',
  'ci',
  'forge',
  'agent',
  'reviewer',
  'bot',
  'report',
  'event',
  'tool',
];

const example = (category: string) =>
  loadPlugin(`./examples/plugins/${category}/index.ts`, repository);

async function signalsOf(plugin: Plugin, files: Record<string, string>, config = {}) {
  const report = await runCheck({
    modules: plugin.modules ?? [],
    fs: memoryFs(files),
    facts,
    config,
  });
  return report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals));
}

describe('example plugins', () => {
  it('loads the license header example and runs its rule with module config', async () => {
    const plugin = await loadPlugin('./examples/tolva-plugin-license-header/index.ts', repository);
    expect(plugin.name).toBe('tolva-plugin-license-header');
    const files = {
      'src/a.ts': '// SPDX-License-Identifier: ISC\nexport const a = 1;\n',
      'src/b.ts': 'export const b = 2;\n',
      'scripts/c.ts': 'run();\n',
    };
    const signals = await signalsOf(plugin, files, { 'license-header': { files: 'src/**' } });
    expect(signals.map((s) => s.location?.path)).toEqual(['src/b.ts']);
  });

  it('loads one example per category alongside the built-ins', async () => {
    const plugins = await Promise.all(categories.map(example));
    expect(plugins.map((plugin) => plugin.name)).toHaveLength(categories.length);
    expect(() => registryOf([...builtinPlugins(), ...plugins])).not.toThrow();
  });

  it('detects and fixes a missing final newline with the check example', async () => {
    const plugin = await example('check');
    const files = { 'a.md': '# a\n', 'b.md': '# b' };
    const signals = await signalsOf(plugin, files);
    expect(signals.map((s) => s.location?.path)).toEqual(['b.md']);
    const rule = plugin.modules?.[0]?.rules[0];
    const fixes = signals.map((s) => rule?.fix?.(s, { fs: memoryFs(files), facts }));
    const steps = (await Promise.all(fixes)).flat();
    expect(steps).toEqual([{ path: 'b.md', content: '# b\n' }]);
  });

  it('reads manifest.toml and gleam.toml bumps with the ecosystem example', async () => {
    const gleam = (await example('ecosystem')).ecosystems?.[0];
    const manifest =
      'packages = [\n  { name = "gleam_json", version = "2.1.0", build_tools = ["gleam"] },\n]\n';
    expect(gleam?.lockfiles?.[0]?.parse?.(manifest)).toEqual([
      { name: 'gleam_json', version: '2.1.0' },
    ]);
    const file = {
      path: 'gleam.toml',
      removed: ['gleam_json = ">= 2.1.0 and < 3.0.0"'],
      added: ['gleam_json = ">= 2.3.0 and < 3.0.0"'],
    };
    expect(gleam?.dependencyUpdates?.[0]?.read(file)).toEqual([
      { ecosystem: 'hex', name: 'gleam_json', from: '2.1.0', to: '2.3.0', path: 'gleam.toml' },
    ]);
  });

  it('parses TAP output with the report example', async () => {
    const format = (await example('report')).reports?.[0];
    const text = 'TAP version 13\nok 1 - adds\nnot ok 2 - subtracts\nok 3 # skip\n';
    const tests = (format?.parse(text) ?? []) as TestCase[];
    expect(tests.map((test) => [test.name, test.failed])).toEqual([
      ['adds', false],
      ['subtracts', true],
    ]);
  });

  it('rejects a payload that does not match the event example', async () => {
    const kind = (await example('event')).events?.[0];
    expect(kind?.payload.parse({ files: 3, missing: 1 })).toEqual({ files: 3, missing: 1 });
    expect(() => kind?.payload.parse({ files: 'x' })).toThrow();
  });
});
