import type { Benchmark, BenchProbe, Signal } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { gitIn, writeFiles } from '../../../runtime/git/git.fixtures.ts';
import type { BenchMeter } from '../../../runtime/recipes/bench.ts';
import { temporaryDirectory } from '../../../runtime/temporary.fixtures.ts';
import { perfJudge } from './perf-judge.ts';
import type { Candidate } from './select.ts';

const limits = { threshold: 10, noise: 2 };
const probe = (value: number, ok = true): BenchProbe => {
  const benchmark: Benchmark = {
    name: 'a',
    unit: 'ms',
    value,
    samples: 5,
    stddev: 1,
    better: 'lower',
  };
  return { ran: true, ok, benchmarks: [benchmark], output: ok ? '' : 'panic', limits };
};

function meterOf(heads: BenchProbe[]): BenchMeter {
  return {
    base: async () => probe(100),
    measure: async () => heads.shift() ?? probe(1000),
    profile: async () => undefined,
    probe: () => async () => probe(100),
  };
}

const signal = { target: { kind: 'benchmark', id: 'a' }, fingerprint: 'f1' } as Signal;
const candidate = { rule: 'bench/slow', signals: [signal] } as Candidate;

async function tree(files: Record<string, string>) {
  const root = await temporaryDirectory('tolva-perf-judge-');
  const git = gitIn(root);
  git('init', '-q', '-b', 'main');
  await writeFiles(root, { 'code.txt': 'a\n', 'a.test.ts': 't\n' });
  git('add', '.');
  git('commit', '-qm', 'base');
  await writeFiles(root, files);
  return root;
}

const judge = (heads: BenchProbe[]) =>
  perfJudge(candidate, {
    meter: meterOf(heads),
    test: undefined,
    isTest: (path) => path.endsWith('.test.ts'),
    command: 'bench',
  });

describe('perfJudge', () => {
  it('beats the base first, then the last kept round', async () => {
    const path = await tree({ 'code.txt': 'b\n' });
    const judged = judge([probe(80), probe(78), probe(60)]);
    expect(await judged.check(path)).toMatchObject({ ok: true, value: { resolved: ['f1'] } });
    expect((await judged.current())[0]?.value).toBe(80);
    expect(await judged.check(path)).toMatchObject({
      ok: false,
      detail: expect.stringContaining('no target'),
    });
    expect(await judged.check(path)).toMatchObject({ ok: true });
    expect((await judged.current())[0]?.value).toBe(60);
  });

  it.each([
    ['nothing changed', {}, 'the agent changed nothing', undefined],
    ['a test changed', { 'a.test.ts': 'u\n' }, 'may not touch tests', true],
  ])('refuses when %s', async (_name, files, detail, refused) => {
    const result = await judge([probe(50)]).check(await tree(files));
    expect(result).toMatchObject({ ok: false, detail: expect.stringContaining(detail) });
    expect('refused' in result && result.refused).toBe(refused ?? false);
  });

  it('fails when the benchmarks fail, with their output for the agent', async () => {
    const result = await judge([probe(50, false)]).check(await tree({ 'code.txt': 'c\n' }));
    expect(result).toEqual({
      ok: false,
      detail: 'the benchmarks fail after the change',
      left: 'panic',
    });
  });
});
