import { describe, expect, it } from 'vitest';
import { runCheck } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { cycle, graphFile, graphReport } from './graph.fixtures.ts';
import { architecture, typeOnlyEdges } from './index.ts';

const engine = graphReport(
  [
    graphFile('src/index.ts', ['src/render/view.ts', 'src/util/text.ts']),
    graphFile('src/render/view.ts', ['src/index.ts', 'src/util/text.ts'], 0, ['src/index.ts']),
    graphFile('src/util/text.ts'),
  ],
  [cycle('iv', ['src/index.ts', 'src/render/view.ts'])],
  [],
);

async function check(config?: unknown) {
  const report = await runCheck({
    modules: [architecture],
    fs: memoryFs({}),
    facts: { ...noFacts, languages: ['typescript'] },
    tools: toolsOf({ 'tolva-metrics': engine }),
    ...(config === undefined ? {} : { config: { architecture: config } }),
  });
  const indicators = report.aspects.flatMap((aspect) => aspect.indicators);
  return {
    signals: indicators.flatMap((indicator) => indicator.signals).map((signal) => signal.message),
    values: indicators
      .filter((indicator) => indicator.unit !== 'signals')
      .map((indicator) => [indicator.id, indicator.value]),
  };
}

describe('imports needed only for type checking', () => {
  it('are no edges by default: no cycle through them, no coupling', async () => {
    const { signals, values } = await check();
    expect(signals).toEqual([]);
    expect(values.slice(0, 3)).toEqual([
      ['graph/cycles', 0],
      ['graph/max-fan-out', 2],
      ['graph/avg-instability', 0.5],
    ]);
  });

  it('count with typeOnlyEdges: include', async () => {
    const { signals, values } = await check({ typeOnlyEdges: 'include' });
    expect(signals).toEqual([
      '2 files import each other in a cycle: src/index.ts, src/render/view.ts',
    ]);
    expect(values.slice(0, 3)).toEqual([
      ['graph/cycles', 1],
      ['graph/max-fan-out', 2],
      ['graph/avg-instability', 0.33],
    ]);
  });

  it.each([
    [undefined, 'ignore'],
    [{}, 'ignore'],
    [{ typeOnlyEdges: 'ignore' }, 'ignore'],
    [{ typeOnlyEdges: 'yes' }, 'ignore'],
    [{ typeOnlyEdges: 'include' }, 'include'],
  ])('reads %o as %s', (config, expected) => {
    expect(typeOnlyEdges(config)).toBe(expected);
  });
});
