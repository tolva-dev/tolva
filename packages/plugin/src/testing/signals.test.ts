import { describe, expect, it } from 'vitest';
import type { Module, Rule } from '../contract.ts';
import { signalOf } from '../helpers.ts';
import { reportsOf } from './reports.ts';
import { signalsOf } from './signals.ts';
import { toolsOf } from './tools.ts';

const rule: Rule = {
  id: 'example/empty-file',
  summary: 'Files are not empty',
  aspect: 'maintainability',
  severity: 'low',
  uses: ['files'],
  detect: ({ outputs, config }) =>
    ((outputs.get('files') ?? []) as string[])
      .filter((path) => path !== (config as { allow?: string } | undefined)?.allow)
      .map((path) =>
        signalOf(rule, 'example', {
          target: { kind: 'file', id: path },
          location: { path },
          message: `${path} is empty`,
          key: [path],
          fixable: 'none',
        }),
      ),
};

const module: Module = {
  id: 'example',
  summary: 'Empty files',
  appliesTo: () => true,
  providers: [
    {
      id: 'files',
      run: async ({ fs }) => {
        const paths = await fs.glob('**');
        const texts = await Promise.all(paths.map((path) => fs.read(path)));
        return paths.filter((_, index) => texts[index] === '').reverse();
      },
    },
  ],
  rules: [rule],
};

describe('signalsOf', () => {
  it('runs the providers and rules over memory files, sorted by location', async () => {
    const signals = await signalsOf(module, { 'b.md': '', 'a.md': '', 'c.md': 'c' });
    expect(signals.map((signal) => signal.location?.path)).toEqual(['a.md', 'b.md']);
  });

  it('passes the module config to its rules', async () => {
    const signals = await signalsOf(
      module,
      { 'a.md': '', 'b.md': '' },
      { config: { allow: 'a.md' } },
    );
    expect(signals.map((signal) => signal.location?.path)).toEqual(['b.md']);
  });
});

describe('reportsOf and toolsOf', () => {
  it('answers recorded reports, their artifacts, and fake tool runs', async () => {
    const { artifacts, reports } = reportsOf({ 'tolva-tests': [] });
    expect(await artifacts.get('tolva-tests')).toEqual(new Map());
    expect(await artifacts.get('tolva-coverage')).toBeUndefined();
    expect(await reports.read('tolva-tests')).toEqual([]);
    const tools = toolsOf({ lizard: { stdout: 'ok', files: { 'out.json': '{}' } } });
    const tool = { name: 'lizard', version: '1.0.0', launcher: 'binary' as const, run: [] };
    expect((await tools.run(tool)).files.get('out.json')).toBe('{}');
    expect(await tools.missing({ ...tool, name: 'other' })).toBe('other 1.0.0 is not installed');
  });
});
