import { describe, expect, it } from 'vitest';
import { benchBaseline } from '@tolva/plugin';
import { tolvaBench } from './index.ts';

const benchmark = { name: 'engine/metrics', unit: 'ms', samples: 10, stddev: 2, better: 'lower' };
const file = JSON.stringify({
  version: 1,
  commit: 'h',
  benchmarks: [{ ...benchmark, value: 110 }],
  base: { commit: 'b', benchmarks: [{ ...benchmark, value: 100 }] },
});

describe('tolva-bench', () => {
  it.each([
    ['bench.json', file, true],
    ['bench.txt', file, false],
    ['other.json', '{"benchmarks":[]}', false],
    ['bad.json', '{"version":1,"benchmarks":[{"name":"a"}]}', false],
  ])('recognizes %s', (path, text, expected) => {
    expect(tolvaBench.sniff(path, text)).toBe(expected);
  });

  it('reads the head and the base', () => {
    expect(tolvaBench.parse(file)).toEqual([
      { ...benchmark, value: 110, run: 'head' },
      { ...benchmark, value: 100, run: 'base' },
    ]);
  });

  it('turns the base into the head of a file of its own', () => {
    const baseline = benchBaseline(file);
    expect(baseline && tolvaBench.parse(baseline)).toEqual([
      { ...benchmark, value: 100, run: 'head' },
    ]);
    expect(benchBaseline(JSON.stringify({ version: 1, benchmarks: [] }))).toBeUndefined();
  });
});
