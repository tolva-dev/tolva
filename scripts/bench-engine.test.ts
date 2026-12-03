import { describe, expect, it } from 'vitest';
import { benchFile, benchmarkOf, lists } from './bench-engine.ts';

describe('bench-engine', () => {
  it.each([
    [[3, 1, 2], 2, 1],
    [[4, 1, 3, 2], 2.5, 1.29],
    [[5], 5, 0],
  ])('summarizes %j by median and sample deviation', (values, value, stddev) => {
    expect(benchmarkOf('engine/graph', values)).toEqual({
      ...{ name: 'engine/graph', unit: 'ms', value, samples: values.length, stddev },
      better: 'lower',
    });
  });

  it('puts the base beside the head', () => {
    const benchmark = benchmarkOf('engine/metrics', [1]);
    expect(benchFile({ command: 'h', commit: 'a' }, [benchmark])).toEqual({
      version: 1,
      commit: 'a',
      benchmarks: [benchmark],
    });
    expect(
      benchFile({ command: 'h' }, [benchmark], { command: 'b', commit: 'c' }, [benchmark]),
    ).toEqual({
      version: 1,
      benchmarks: [benchmark],
      base: { commit: 'c', benchmarks: [benchmark] },
    });
  });

  it('times only the subcommands the build lists', () => {
    const help = 'Commands:\n  duplicates  Blocks\n  graph       The import graph\n';
    expect([[], ['graph'], ['api']].map((args) => lists(help, args))).toEqual([true, true, false]);
  });
});
