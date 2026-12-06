import type { Benchmark } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { climbVerdict } from './perf-verdict.ts';

const limits = { threshold: 10, noise: 2 };
const bench = (a: number, b = 100): Benchmark[] =>
  [
    ['a', a],
    ['b', b],
  ].map(([name, value]) => ({
    ...{ name: name as string, value: value as number, unit: 'ms', samples: 5, stddev: 1 },
    better: 'lower' as const,
  }));

describe('climbVerdict', () => {
  it.each([
    ['a target faster than the round before', bench(70), bench(80), true, 'a'],
    [
      'a target faster, another benchmark slower',
      bench(70, 130),
      bench(80),
      false,
      'slower than before: b 100 → 130 ms (+30%)',
    ],
    [
      'no gain beyond the noise',
      bench(78),
      bench(80),
      false,
      'no target benchmark is faster than before',
    ],
    ['only a benchmark nobody targets faster', bench(80, 50), bench(80), false, 'no target'],
  ])('judges %s', (_name, head, kept, ok, text) => {
    const verdict = climbVerdict({ targets: ['a'], head, kept, base: bench(100), limits });
    expect(verdict.ok).toBe(ok);
    expect(verdict.ok ? verdict.faster.join() : verdict.detail).toContain(text);
  });

  it('names the round’s own gain when the base is still within the noise', () => {
    const verdict = climbVerdict({
      targets: ['a'],
      head: bench(90),
      kept: bench(105),
      base: bench(95),
      limits,
    });
    expect(verdict).toMatchObject({ ok: true, faster: ['a'] });
  });
});
