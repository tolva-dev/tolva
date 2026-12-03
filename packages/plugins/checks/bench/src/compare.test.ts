import type { BenchmarkResult } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { regressions } from './compare.ts';

const limits = { threshold: 10, noise: 2 };

function result(run: 'head' | 'base', value: number, extra: Partial<BenchmarkResult> = {}) {
  const base = { name: 'a', unit: 'ms', samples: 10, stddev: 1, better: 'lower' as const };
  return { ...base, value, run, ...extra };
}

describe('regressions', () => {
  it.each([
    ['slower beyond both limits', 120, 100, {}, [20]],
    ['within the threshold', 109, 100, {}, []],
    ['within the noise', 120, 100, { stddev: 10 }, []],
    ['faster', 80, 100, {}, []],
    ['higher is better and it dropped', 80, 100, { better: 'higher' as const }, [20]],
  ])('%s', (_, head, base, extra, expected) => {
    const found = regressions([result('head', head, extra), result('base', base, extra)], limits);
    expect(found.map((each) => each.percent)).toEqual(expected);
  });

  it('compares only benchmarks with a base of the same name and unit', () => {
    const found = regressions(
      [
        result('head', 200),
        result('head', 200, { name: 'b' }),
        result('base', 100, { name: 'b', unit: 'B' }),
      ],
      limits,
    );
    expect(found).toEqual([]);
  });
});
