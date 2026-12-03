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
  it('gives the base the benchmarks measured beside the head, and nothing else', async () => {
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
});
