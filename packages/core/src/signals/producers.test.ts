import { describe, expect, it } from 'vitest';
import type { Ecosystem, ToolRequirement } from '../contracts/plugin.ts';
import type { Module } from '../contracts/module.ts';
import { memoryFs } from '../contracts/fs.fixtures.ts';
import { moduleProducers, producerOfTool, repositoryProducers } from './producers.ts';

const tool = (name: string, run: string[], builtFrom?: string): ToolRequirement => ({
  ...{ name, version: '1.0.0', launcher: 'binary', run },
  ...(builtFrom && { builtFrom }),
});
const engine = 'crates/engine';

describe('producerOfTool', () => {
  it.each([
    ['a tool by its name', tool('lizard', ['{root}']), 'lizard'],
    ['an engine subcommand', tool('engine', ['graph', '{root}'], engine), 'engine:graph'],
    ['an engine run without one', tool('engine', ['--root', '{root}'], engine), 'engine'],
  ])('%s', (_, given, id) => {
    expect(producerOfTool(given)).toBe(id);
  });
});

const facts = { languages: [], packageManagers: [], testRunners: [], ci: [] };
const moduleWith = (id: string, tools: ToolRequirement[], applies = true): Module => ({
  ...{ id, summary: id, appliesTo: () => applies, requires: { tools } },
  ...{ providers: [], rules: [] },
});

describe('moduleProducers', () => {
  it('groups the tools of applicable modules into one producer each, without repeats', () => {
    const graph = tool('engine', ['graph', '{root}'], engine);
    const modules = [
      moduleWith('a', [graph, tool('lizard', ['{root}'])]),
      moduleWith('b', [graph]),
      moduleWith('c', [tool('knip', [])], false),
    ];
    const here = () => ({ facts, ecosystems: [], config: undefined });
    const producers = moduleProducers(modules, here);
    expect(producers.map((each) => [each.id, each.tools?.length])).toEqual([
      ['engine:graph', 1],
      ['lizard', 1],
    ]);
    expect(producers.every((each) => each.side === 'tolva' && !each.run)).toBe(true);
  });
});

describe('repositoryProducers', () => {
  const ecosystem: Ecosystem = {
    id: 'demo',
    ciRecipes: [
      {
        id: 'demo',
        applies: async () => true,
        actions: [],
        steps: async () => ['      - run: make test'],
        reports: async () => ({ junit: 'out/junit.xml' }),
      },
    ],
  };
  const input = { fs: memoryFs({}), facts, ecosystems: [ecosystem] };
  const producer = (id: string) => repositoryProducers.find((each) => each.id === id);

  it('reads report paths and CI steps from the first recipe that applies', async () => {
    expect(await producer('tests')?.reports?.(input)).toEqual(['out/junit.xml']);
    expect(await producer('coverage')?.reports?.(input)).toEqual([]);
    expect(await producer('tests')?.steps?.(input, (action) => action)).toEqual([
      '      - run: make test',
    ]);
  });

  it('collects benchmarks from the conventional report path, without a recipe', async () => {
    expect(await producer('bench')?.reports?.({ ...input, ecosystems: [] })).toEqual([
      'reports/bench.json',
    ]);
    expect(producer('bench')?.artifact.name).toBe('tolva-bench');
  });

  it('has nothing to collect without a recipe', async () => {
    expect(await producer('tests')?.reports?.({ ...input, ecosystems: [] })).toEqual([]);
  });

  it('reads the SBOM path from the license listing of the recipe', async () => {
    const listed = (path?: string): Ecosystem => ({
      id: 'demo',
      ciRecipes: [
        {
          ...(ecosystem.ciRecipes?.[0] as NonNullable<Ecosystem['ciRecipes']>[number]),
          ...(path && { licenses: () => ({ steps: [], path }) }),
        },
      ],
    });
    const sbom = (given: Ecosystem) =>
      producer('sbom')?.reports?.({ ...input, ecosystems: [given] });
    expect(await sbom(listed('out/licenses.json'))).toEqual(['out/licenses.json']);
    expect(await sbom(listed())).toEqual([]);
  });

  it('produces coverage locally with the first coverage command that applies', async () => {
    const command = (id: string, applies: boolean) => ({
      ...{ id, applies: async () => applies, commands: () => [] },
    });
    const covered: Ecosystem = {
      id: 'demo',
      coverage: [command('skipped', false), command('vitest', true), command('later', true)],
    };
    const local = (ecosystems: Ecosystem[]) =>
      producer('coverage')?.local?.({ ...input, ecosystems });
    expect((await local([{ id: 'bare' }, covered]))?.id).toBe('vitest');
    expect(await local([{ id: 'bare' }])).toBeUndefined();
  });
});
