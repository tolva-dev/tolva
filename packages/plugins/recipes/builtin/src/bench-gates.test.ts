import type { Benchmark, BenchProbe, StepContext } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { benchGate, profile } from './bench-gates.ts';

const limits = { threshold: 10, noise: 2 };
const benchmark = (name: string, value: number): Benchmark => ({
  ...{ name, value, unit: 'ms', samples: 10, stddev: 1, better: 'lower' },
});
const probe = (...benchmarks: Benchmark[]): BenchProbe => ({
  ...{ ran: true, ok: true, benchmarks, output: '', limits },
});
const notRun: BenchProbe = { ran: false, ok: true, benchmarks: [], output: '', limits };
const broken: BenchProbe = { ran: true, ok: false, benchmarks: [], output: 'boom', limits };

function contextOf(base: BenchProbe | undefined, head: BenchProbe | undefined): StepContext {
  return {
    steps: [],
    changed: async () => [],
    isTest: () => false,
    tests: async () => ({ ran: true, ok: true, output: '' }),
    ...(base && head && { bench: async (at) => (at === 'base' ? base : head) }),
  };
}

const base = probe(benchmark('a', 100), benchmark('b', 100));

describe('benchGate', () => {
  it.each([
    [
      'one faster, none slower',
      probe(benchmark('a', 80), benchmark('b', 101)),
      'passed',
      'a 100 → 80 ms (-20%)',
    ],
    [
      'one faster, one slower',
      probe(benchmark('a', 80), benchmark('b', 130)),
      'failed',
      'slower: b 100 → 130 ms (+30%)',
    ],
    [
      'nothing faster beyond the noise',
      probe(benchmark('a', 95), benchmark('b', 100)),
      'failed',
      'no benchmark is faster',
    ],
    ['the head failing', broken, 'failed', 'the benchmarks fail on the head'],
    ['no benchmark printed', probe(), 'failed', 'printed no benchmark on the head'],
  ])('judges %s', async (_name, head, status, detail) => {
    const result = await benchGate().run(contextOf(base, head));
    expect(result.status).toBe(status);
    expect(result.detail ?? result.evidence?.[0]?.detail).toContain(detail);
  });

  it.each([
    ['no bench probe', undefined],
    ['no bench command', notRun],
  ])('fails with %s', async (_name, run) => {
    const result = await benchGate().run(contextOf(run, run));
    expect(result).toEqual({ status: 'failed', detail: expect.stringContaining('revise.bench') });
  });
});

describe('profile', () => {
  it('keeps the base benchmarks as evidence', async () => {
    const result = await profile().run(contextOf(base, base));
    expect(result).toMatchObject({ status: 'passed' });
    expect(result.evidence?.[0]).toEqual({
      kind: 'profile',
      detail: 'a 100 ms ±1 (10 samples); b 100 ms ±1 (10 samples)',
      paths: [],
    });
  });

  it('fails when the base cannot be benchmarked', async () => {
    expect((await profile().run(contextOf(broken, broken))).detail).toContain('fail on the base');
  });
});
