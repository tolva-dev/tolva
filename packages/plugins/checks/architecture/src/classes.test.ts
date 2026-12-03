import { describe, expect, it } from 'vitest';
import { runCheck } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { graphClass, graphFile, graphReport } from './graph.fixtures.ts';
import { architecture, maxLcom4Of } from './index.ts';

const engine = graphReport(
  [graphFile('src/cart.ts'), graphFile('src/shape.ts'), graphFile('src/cart.test.ts')],
  [],
  [],
  [
    graphClass('src/cart.ts', 'Cart', { line: 3, methods: 4, wmc: 7, lcom4: 3 }),
    graphClass('src/shape.ts', 'Shape', { methods: 2, wmc: 2, lcom4: 1, noc: 1 }),
    graphClass('src/shape.ts', 'Square', { line: 9, methods: 1, wmc: 3, dit: 2, lcom4: 1 }),
    graphClass('src/cart.test.ts', 'FakeCart', { wmc: 40, dit: 5, lcom4: 9 }),
  ],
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
    signals: indicators.flatMap((indicator) => indicator.signals),
    values: indicators
      .filter((indicator) => indicator.id.startsWith('classes/'))
      .map((indicator) => [indicator.id, indicator.value, indicator.unit]),
  };
}

describe('class metrics', () => {
  it('records the count and the highest WMC, LCOM4, and DIT of product classes', async () => {
    expect((await check()).values).toEqual([
      ['classes/count', 3, 'classes'],
      ['classes/wmc-max', 7, 'cyclomatic'],
      ['classes/lcom4-max', 3, 'groups'],
      ['classes/dit-max', 2, 'depth'],
    ]);
  });

  it('reports no low-cohesion classes unless maxLcom4 is set', async () => {
    expect((await check()).signals).toEqual([]);
  });

  it('reports product classes over maxLcom4, fingerprinted by path and name', async () => {
    const { signals } = await check({ maxLcom4: 2 });
    expect(signals.map((signal) => [signal.rule, signal.message, signal.location])).toEqual([
      [
        'architecture/low-cohesion',
        'Cart has 3 groups of methods sharing no member, over 2',
        { path: 'src/cart.ts', startLine: 3 },
      ],
    ]);
    const again = await check({ maxLcom4: 1 });
    expect(again.signals[0]?.fingerprint).toBe(signals[0]?.fingerprint);
  });
});

describe('maxLcom4Of', () => {
  it.each([
    [{ maxLcom4: 3 }, 3],
    [{ maxLcom4: 0 }, undefined],
    [{ maxLcom4: 1.5 }, undefined],
    [{ maxLcom4: '3' }, undefined],
    [undefined, undefined],
  ])('reads %j as %s', (config, expected) => {
    expect(maxLcom4Of(config)).toBe(expected);
  });
});
