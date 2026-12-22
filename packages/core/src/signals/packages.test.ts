import { describe, expect, it } from 'vitest';
import { memoryFs } from '../contracts/fs.fixtures.ts';
import { outputOf, type Module, type Provider, type Rule } from '../contracts/module.ts';
import { entryFromReport } from '../model/history.ts';
import { runCheck, type CheckOptions } from './check.ts';
import { diffReports } from './diff.ts';
import { fingerprint } from './fingerprint.ts';
import { withoutParts } from './parts.ts';
import type { Signal } from './signal.ts';

const facts = { languages: [], packageManagers: [], testRunners: [], ci: [] };
const files: Provider<string[]> = { id: 'files', run: async ({ fs }) => fs.glob('**/*') };

function signal(path: string): Signal {
  return {
    ...{ rule: 'demo/todo', module: 'demo', severity: 'low', message: path, value: {} },
    ...{ target: { kind: 'file', id: path }, location: null, fixable: 'none' },
    fingerprint: fingerprint('demo/todo', path),
  };
}

const todo: Rule = {
  id: 'demo/todo',
  summary: 'Files named todo, or named by the `name` option',
  aspect: 'maintainability',
  severity: 'low',
  uses: ['files'],
  detect: (input) => {
    const name = (input.config as { name?: string } | undefined)?.name ?? 'todo';
    return outputOf(input, files)
      .filter((path) => path.includes(name))
      .map(signal);
  },
};

const fileCount: Rule = {
  ...todo,
  id: 'demo/files',
  detect: () => [],
  metric: {
    direction: 'down',
    unit: 'files',
    value: (input) => outputOf(input, files).length,
    parts: (input) => Object.fromEntries(outputOf(input, files).map((path) => [`${path}#x`, 1])),
    within: (input, inside) => outputOf(input, files).filter(inside).length,
  },
};

const total: Rule = {
  ...fileCount,
  id: 'demo/total',
  metric: { direction: 'down', unit: 'files', value: () => 9 },
};

const demo: Module = {
  id: 'demo',
  summary: 'Demo',
  appliesTo: () => true,
  providers: [files],
  rules: [todo, fileCount, total],
};

const packages = [
  { name: 'a', path: 'packages/a', dependsOn: [] },
  {
    name: 'b',
    path: 'packages/b',
    dependsOn: ['a'],
    overrides: { modules: { demo: { name: 'fixme' } } },
  },
];

const options = (files: Record<string, string>, extra: Partial<CheckOptions> = {}) => ({
  modules: [demo],
  fs: memoryFs(files),
  facts,
  packages,
  ...extra,
});

const tree = {
  'todo.md': '',
  'packages/a/todo.ts': '',
  'packages/a/index.ts': '',
  'packages/b/todo.ts': '',
  'packages/b/fixme.ts': '',
};

const values = (report: Awaited<ReturnType<typeof runCheck>>, name: string) =>
  entryFromReport(report, 'c', 't').packages?.[name];

describe('package reports', () => {
  it('counts the signals and metrics of each package, under its own module options', async () => {
    const report = await runCheck(options(tree));
    expect(values(report, 'a')).toEqual({ 'demo/todo': 1, 'demo/files': 2 });
    expect(values(report, 'b')).toEqual({ 'demo/todo': 1, 'demo/files': 2 });
    expect(report.packages?.[1]?.aspects[0]?.indicators[0]?.signals[0]?.target.id).toBe(
      'packages/b/fixme.ts',
    );
    expect(entryFromReport(report, 'c', 't').values).toEqual({
      'demo/todo': 3,
      'demo/files': 5,
      'demo/total': 9,
    });
  });

  it('leaves the report and the history line unchanged without packages', async () => {
    const report = await runCheck(options(tree, { packages: [] }));
    expect(report).not.toHaveProperty('packages');
    expect(entryFromReport(report, 'c', 't')).not.toHaveProperty('packages');
  });

  it('judges a package against its own history and keeps only its parts', async () => {
    const records = [
      { commit: 'x', recordedAt: 't', values: {}, packages: { a: { 'demo/todo': 0 } } },
    ];
    const report = await runCheck(
      options(tree, { records, weights: { maintainability: 'critical' } }),
    );
    const indicator = report.packages?.[0]?.aspects[0]?.indicators.find(
      (i) => i.id === 'demo/files',
    );
    expect(indicator?.parts).toEqual({ 'packages/a/index.ts#x': 1, 'packages/a/todo.ts#x': 1 });
    expect(report.packages?.[0]?.aspects[0]?.indicators[0]).toMatchObject({ best: 0, value: 1 });
    expect(withoutParts(report).packages?.[0]?.aspects[0]?.indicators[1]).not.toHaveProperty(
      'parts',
    );
  });

  it('compares each package with itself at the base', async () => {
    const base = await runCheck(
      options({ 'packages/a/index.ts': '' }, { packages: packages.slice(0, 1) }),
    );
    const head = await runCheck(options(tree));
    const diff = diffReports(base, head, 'base');
    const [a, b] = diff.packages ?? [];
    expect(a?.aspects[0]?.indicators[0]).toMatchObject({ base: 0, value: 1 });
    expect(a?.aspects[0]?.indicators[0]?.signals[0]?.diff).toBe('new');
    expect(b?.aspects[0]?.indicators[0]).toMatchObject({ base: null, baseStatus: null });
    expect(b?.aspects[0]?.indicators[0]?.signals[0]?.diff).toBe('unknown');
  });
});
