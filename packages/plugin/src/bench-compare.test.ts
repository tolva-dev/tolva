import { describe, expect, it } from 'vitest';
import type { Benchmark } from './bench.ts';
import { compareBenchmarks } from './bench-compare.ts';

function benchmark(value: number, extra: Partial<Benchmark> = {}): Benchmark {
  return { name: 'a', unit: 'ms', samples: 10, stddev: 1, better: 'lower', value, ...extra };
}

describe('compareBenchmarks', () => {
  it.each([
    ['slower beyond both limits', 120, 100, {}, 'regressed', 20],
    ['within the threshold', 109, 100, {}, 'unchanged', 9],
    ['within the noise', 120, 100, { stddev: 10 }, 'unchanged', 20],
    ['faster beyond both limits', 80, 100, {}, 'improved', -20],
    ['higher is better and it dropped', 80, 100, { better: 'higher' as const }, 'regressed', 20],
  ])('%s', (_, head, base, extra, outcome, worse) => {
    const [found] = compareBenchmarks([benchmark(head, extra)], [benchmark(base, extra)]);
    expect(found).toMatchObject({ outcome, worse });
  });

  it('compares only benchmarks with a base of the same name and unit', () => {
    const head = [benchmark(200), benchmark(200, { name: 'b' })];
    expect(compareBenchmarks(head, [benchmark(100, { name: 'b', unit: 'B' })])).toEqual([]);
  });

  it('takes the limits it is given', () => {
    const limits = { threshold: 50, noise: 2 };
    expect(compareBenchmarks([benchmark(120)], [benchmark(100)], limits)[0]?.outcome).toBe(
      'unchanged',
    );
  });
});
