import type { Benchmark } from '@tolva/core';
import { compareBenchmarks } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { benchTable, recordedBench } from './bench.ts';

const benchmark = (value: number): Benchmark => ({
  ...{ name: 'a', unit: 'ms', value, samples: 5, stddev: 1, better: 'lower' },
});

describe('recordedBench', () => {
  it('keeps each side with its samples', () => {
    const [recorded] = recordedBench(compareBenchmarks([benchmark(130)], [benchmark(100)]));
    expect(recorded).toEqual({
      ...{ name: 'a', unit: 'ms', better: 'lower', worse: 30, outcome: 'regressed' },
      base: { value: 100, samples: 5, stddev: 1 },
      head: { value: 130, samples: 5, stddev: 1 },
    });
  });
});

describe('benchTable', () => {
  it('is empty without benchmarks', () => {
    expect(benchTable(undefined)).toEqual([]);
  });

  it('marks a slower benchmark', () => {
    const rows = benchTable(recordedBench(compareBenchmarks([benchmark(130)], [benchmark(100)])));
    expect(rows.at(-1)).toBe('| `a` | 100 ms ±1 (n=5) | 130 ms ±1 (n=5) | +30% | ❌ slower |');
  });
});
