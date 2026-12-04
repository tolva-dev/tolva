import { join } from 'node:path';
import { runCheck, topicOf, type Plugin, type TestCase } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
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
  'notifier',
  'event',
  'topic',
  'tool',
  'recipe',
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

  it('collects the TAP report its producer writes, for a JavaScript repository', async () => {
    const producer = (await example('report')).producers?.[0];
    const input = (languages: string[]) => ({
      fs: memoryFs({}),
      facts: { ...facts, languages },
      ecosystems: [],
    });
    expect(producer).toMatchObject({ side: 'repository', artifact: { name: 'tolva-tests' } });
    expect(await producer?.reports?.(input(['javascript']))).toEqual(['reports/tests.tap']);
    expect(await producer?.reports?.(input([]))).toEqual([]);
  });

  it('registers the topic example so decisions resolve it after the built-in topics', async () => {
    const registry = registryOf([...builtinPlugins(), await example('topic')]);
    const release = topicOf('release-train:release', registry.topics);
    expect(release?.default).toEqual({ verb: 'ship', afterDays: 3 });
    expect(topicOf('verdict', registry.topics)?.id).toBe('verdict');
  });

  it('asks the topic example when the changelog has unreleased changes, and ships', async () => {
    const asker = (await example('topic')).asks?.[0];
    const changelog = '# Changelog\n\n## Unreleased\n\n- adds x\n- fixes y\n\n## 1.0.0\n\n- z\n';
    const input = { fs: memoryFs({ 'CHANGELOG.md': changelog }), indicators: [], records: [] };
    const [ask] = (await asker?.ask(input)) ?? [];
    expect(ask).toMatchObject({ subject: { kind: 'repository' }, facts: ['adds x', 'fixes y'] });
    const empty = { ...input, fs: memoryFs({ 'CHANGELOG.md': '## Unreleased\n\n## 1.0.0\n' }) };
    expect(await asker?.ask(empty)).toEqual([]);
    const resolution = { topic: 'release-train:release', subject: { kind: 'repository' as const } };
    const ship = { ...resolution, verb: 'ship', version: ask?.version ?? '', issue: 4 };
    expect(asker?.apply?.(ship)).toMatchObject([{ kind: 'issue', key: ask?.version }]);
    expect(asker?.apply?.({ ...ship, verb: 'skip' })).toBeUndefined();
  });

  it('opens the forge example as a full forge that names what it does not implement', async () => {
    const forge = (await example('forge')).forges?.[0];
    const repo = forge?.matches('https://git.example.com/o/r.git');
    expect(repo).toEqual({ owner: 'o', name: 'r' });
    const credential = { identity: { kind: 'user' as const, source: 't' }, token: async () => 't' };
    const client = repo && forge?.open(repo, { ...credential, description: 't' });
    await expect(client?.merge(1, 'sha', 'title')).rejects.toThrow('does not implement merge');
  });

  it('rejects a payload that does not match the event example', async () => {
    const kind = (await example('event')).events?.[0];
    expect(kind?.payload.parse({ files: 3, missing: 1 })).toEqual({ files: 3, missing: 1 });
    expect(() => kind?.payload.parse({ files: 'x' })).toThrow();
  });

  it('posts the title and items with the notifier example', async () => {
    const notifier = (await example('notifier')).notifiers?.[0];
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response());
    const item = { key: 'k', reason: 'budget' as const, repo: 'o/r', subject: 'repository' };
    const notification = {
      ...{ title: 'o/r repository daily budget spent', digest: false },
      items: [{ ...item, text: 'daily budget of 5 calls for the repository spent', at: 'now' }],
    };
    await notifier?.send(notification, { config: { url: 'https://push.example/t' }, fetch });
    expect(fetch.mock.calls[0]?.[1]?.body).toBe(
      'o/r repository daily budget spent\no/r repository: daily budget of 5 calls for the repository spent',
    );
  });

  it('gates a change outside the docs with the recipe example', async () => {
    const step = (await example('recipe')).recipes?.[0]?.steps[1];
    const context = (changed: string[]) => ({
      steps: [],
      changed: async () => changed,
      isTest: () => false,
      tests: async () => ({ ran: false, ok: true, output: '' }),
    });
    if (step?.type !== 'deterministic') throw new Error('the gate is missing');
    expect(await step.run(context(['README.md']))).toEqual({ status: 'passed' });
    expect(await step.run(context(['README.md', 'src/a.ts']))).toMatchObject({ status: 'failed' });
  });

  it('classifies a work that names only docs with the recipe example’s rule', async () => {
    const [rule] = (await example('recipe')).workTypes?.[0]?.rules ?? [];
    const work = (kinds: ('docs' | 'code')[]) => ({
      origin: 'build',
      labels: [],
      files: kinds.map((kind, index) => ({ path: `f${index}`, kind })),
    });
    expect(rule?.matches(work(['docs', 'docs']))).toBe(true);
    expect(rule?.matches(work(['docs', 'code']))).toBe(false);
    expect(rule?.matches(work([]))).toBe(false);
  });
});
