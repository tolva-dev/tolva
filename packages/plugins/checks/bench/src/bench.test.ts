import { runCheck, type BenchmarkResult } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { memoryFs, noFacts, reportsOf } from '@tolva/core/testing';
import { bench } from './index.ts';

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
});
