import { staticArtifacts } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { baselineArtifacts } from './baseline-artifacts.ts';

const benchmark = { name: 'a', unit: 'ms', samples: 3, stddev: 1, better: 'lower' };
const withBase = JSON.stringify({
  version: 1,
  benchmarks: [{ ...benchmark, value: 2 }],
  base: { commit: 'b', benchmarks: [{ ...benchmark, value: 1 }] },
});

describe('baselineArtifacts', () => {
  it('gives the base the benchmarks measured beside the head, and none of its other artifacts', async () => {
    const head = staticArtifacts({
      'tolva-bench': { 'bench.json': withBase },
      'tolva-coverage': { 'lcov.info': 'TN:' },
    });
    const base = baselineArtifacts(head);
    const files = await base.get('tolva-bench');
    expect(JSON.parse(files?.get('bench.json') ?? '')).toEqual({
      version: 1,
      commit: 'b',
      benchmarks: [{ ...benchmark, value: 1 }],
    });
    expect(await base.get('tolva-coverage')).toBeUndefined();
  });

  it('has no benchmarks for the base when CI measured none', async () => {
    const head = staticArtifacts({
      'tolva-bench': { 'bench.json': JSON.stringify({ version: 1, benchmarks: [] }) },
    });
    expect(await baselineArtifacts(head).get('tolva-bench')).toBeUndefined();
  });

  it("reads the base's other artifacts from its own CI, never from the head's", async () => {
    const head = staticArtifacts({
      'tolva-bench': { 'bench.json': withBase },
      'tolva-coverage': { 'lcov.info': 'head' },
    });
    const own = staticArtifacts({
      'tolva-bench': { 'bench.json': JSON.stringify({ version: 1, benchmarks: [] }) },
      'tolva-coverage': { 'lcov.info': 'base' },
    });
    const base = baselineArtifacts(head, own);
    expect((await base.get('tolva-coverage'))?.get('lcov.info')).toBe('base');
    expect(JSON.parse((await base.get('tolva-bench'))?.get('bench.json') ?? '').commit).toBe('b');
    expect(await base.get('tolva-tests')).toBeUndefined();
  });
});
