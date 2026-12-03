import { describe, expect, it } from 'vitest';
import { runCheck, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { cycle, graphFile, graphReport } from './graph.fixtures.ts';
import { architecture, parseModuleGraph } from './index.ts';

const engine = graphReport(
  [
    graphFile('src/a.ts', ['src/b.ts', 'src/util/c.ts'], 2),
    graphFile('src/b.ts', ['src/a.ts'], 1),
    graphFile('src/util/c.ts', [], 3),
    graphFile('src/a.test.ts', ['src/a.ts', 'src/b.ts', 'src/util/c.ts'], 0),
    graphFile('src/t.test.ts', ['src/u.test.ts'], 0),
    graphFile('src/u.test.ts', ['src/t.test.ts'], 0),
  ],
  [cycle('ab', ['src/a.ts', 'src/b.ts']), cycle('tu', ['src/t.test.ts', 'src/u.test.ts'])],
);

async function check(tools: ToolSource, languages = ['typescript']) {
  const report = await runCheck({
    modules: [architecture],
    fs: memoryFs({}),
    facts: { ...noFacts, languages },
    tools,
  });
  const indicators = report.aspects.flatMap((aspect) => aspect.indicators);
  return {
    report,
    signals: indicators.flatMap((indicator) => indicator.signals),
    values: indicators
      .filter((indicator) => indicator.unit !== 'signals')
      .map((indicator) => [indicator.id, indicator.value, indicator.unit]),
  };
}

describe('architecture module', () => {
  it('reports each cycle of product sources, fingerprinted by its members', async () => {
    const { signals } = await check(toolsOf({ 'tolva-metrics': engine }));
    expect(signals.map((signal) => [signal.rule, signal.message, signal.value.members])).toEqual([
      [
        'architecture/dependency-cycle',
        '2 files import each other in a cycle: src/a.ts, src/b.ts',
        ['src/a.ts', 'src/b.ts'],
      ],
    ]);
    const files = [graphFile('src/a.ts', ['src/b.ts']), graphFile('src/b.ts', ['src/a.ts'])];
    const moved = graphReport(files, [cycle('other', ['src/a.ts', 'src/b.ts'])]);
    const again = await check(toolsOf({ 'tolva-metrics': moved }));
    expect(again.signals[0]?.fingerprint).toBe(signals[0]?.fingerprint);
  });

  it('records cycles, fan-out, instability, exported functions, and classes of product sources', async () => {
    expect((await check(toolsOf({ 'tolva-metrics': engine }))).values).toEqual([
      ['graph/cycles', 1, 'cycles'],
      ['graph/max-fan-out', 2, 'files'],
      ['graph/avg-instability', 0.5, 'ratio'],
      ['api/exported-count', 6, 'functions'],
      ['classes/count', 0, 'classes'],
      ['classes/wmc-max', 0, 'cyclomatic'],
      ['classes/lcom4-max', 0, 'groups'],
      ['classes/dit-max', 0, 'depth'],
    ]);
  });

  it('has no values without the engine', async () => {
    const { report, values } = await check(toolsOf({}));
    expect(values).toEqual([]);
    expect(report.modules[0]?.id).toBe('architecture');
  });

  it('applies only to languages the engine reads imports of', async () => {
    const { report } = await check(toolsOf({ 'tolva-metrics': engine }), ['php']);
    expect(report.modules[0]?.status).toBe('skipped');
  });
});

describe('parseModuleGraph', () => {
  it('reads the files and cycles of a schema 1 report', () => {
    const graph = parseModuleGraph(graphReport([graphFile('a.ts')], [cycle('x', ['a', 'b'])]));
    expect(graph.files.map((file) => file.path)).toEqual(['a.ts']);
    expect(graph.cycles.map((each) => each.id)).toEqual(['x']);
  });

  it('fails on a schema it does not know', () => {
    expect(() => parseModuleGraph('{"schema":2}')).toThrow('tolva-metrics graph schema 2 is not 1');
  });
});
