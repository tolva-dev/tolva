import { runCheck, type BenchmarkResult } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { memoryFs, noFacts, reportsOf } from '@tolva/core/testing';
import { bench, regression } from './index.ts';
import { missesTarget, targetsOf } from './slow.ts';

const shared = { unit: 'ms', samples: 10, stddev: 2, better: 'lower' as const };
const results: BenchmarkResult[] = [
  { ...shared, name: 'engine/metrics', value: 150, run: 'head' },
  { ...shared, name: 'engine/graph', value: 101, run: 'head' },
  { ...shared, name: 'engine/metrics', value: 100, run: 'base' },
  { ...shared, name: 'engine/graph', value: 100, run: 'base' },
];

async function indicators(config?: Record<string, unknown>) {
  const report = await runCheck({
    modules: [bench],
    fs: memoryFs({}),
    facts: noFacts,
    ...reportsOf({ 'tolva-bench': results }),
    ...(config && { config: { bench: config } }),
  });
  return report.aspects.find((aspect) => aspect.id === 'performance-efficiency')?.indicators ?? [];
}

describe('bench module', () => {
  it('reports one informational indicator per head benchmark', async () => {
    const found = (await indicators()).filter((each) => each.id.startsWith('bench/result:'));
    expect(
      found.map(({ id, value, unit, direction, informational }) => ({
        id,
        value,
        unit,
        direction,
        informational,
      })),
    ).toEqual([
      {
        id: 'bench/result:engine/metrics',
        value: 150,
        unit: 'ms',
        direction: 'down',
        informational: true,
      },
      {
        id: 'bench/result:engine/graph',
        value: 101,
        unit: 'ms',
        direction: 'down',
        informational: true,
      },
    ]);
  });

  it('signals the benchmarks worse than the base beyond the threshold and the noise', async () => {
    const regression = (await indicators()).find((each) => each.id === 'bench/regression');
    expect(regression?.value).toBe(1);
    expect(regression?.signals.map((signal) => signal.message)).toEqual([
      'is 50% worse than the base (100 → 150 ms, ±2)',
    ]);
  });

  it('reads the threshold from the module config', async () => {
    const regression = (await indicators({ threshold: 60 })).find(
      (each) => each.id === 'bench/regression',
    );
    expect(regression?.signals).toEqual([]);
  });

  it('hands its signals to the perf recipe, one benchmark per pull request', async () => {
    const found = (await indicators()).find((each) => each.id === 'bench/regression');
    expect(found?.signals.map((signal) => signal.fixable)).toEqual(['agent']);
    expect(regression.agentFix).toMatchObject({ batch: 1, remeasure: 'tolva-bench' });
    expect(regression.brief).toContain('faster without changing behavior');
  });

  it('signals the head benchmarks worse than their configured target', async () => {
    const config = { targets: { 'engine/metrics': 120, 'engine/graph': 200 } };
    const found = (await indicators(config)).find((each) => each.id === 'bench/slow');
    expect(found?.value).toBe(1);
    expect(found?.signals.map((signal) => [signal.target.id, signal.message])).toEqual([
      ['engine/metrics', 'is 150 ms (±2), worse than its target of 120 ms'],
    ]);
  });
});

describe('bench targets', () => {
  it.each([
    ['no config', undefined, {}],
    ['not an object', { targets: 3 }, {}],
    ['numbers only', { targets: { a: 1, b: 'x' } }, { a: 1 }],
  ])('reads %s', (_, config, expected) => {
    expect(targetsOf(config)).toEqual(expected);
  });

  it.each([
    ['lower is better, above', 'lower', 11, true],
    ['lower is better, at', 'lower', 10, false],
    ['higher is better, below', 'higher', 9, true],
    ['higher is better, above', 'higher', 11, false],
  ] as const)('%s the target', (_, better, value, missed) => {
    const result = { ...shared, better, name: 'a', value, run: 'head' as const };
    expect(missesTarget(result, 10)).toBe(missed);
  });
});
