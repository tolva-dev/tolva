import { runCheck, type FileCoverage, type Signal } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { memoryFs, noFacts, reportsOf } from '@tolva/core/testing';
import { coverage, lineCoverage } from './index.ts';

const records = [
  {
    path: '/home/runner/work/app/app/src/a.ts',
    found: 3,
    hit: 1,
    uncovered: [2, 3],
    covered: [1],
  },
  { path: 'src/b.ts', found: 2, hit: 1, uncovered: [5], covered: [1] },
  { path: '/elsewhere/vendor.ts', found: 1, hit: 0, uncovered: [1], covered: [] },
];

const fs = memoryFs({ 'src/a.ts': '', 'src/b.ts': '', 'src/big.ts': '', 'src/small.ts': '' });

async function signalsOf(files: FileCoverage[]) {
  const reports = reportsOf({ 'tolva-coverage': files });
  const report = await runCheck({ modules: [coverage], fs, facts: noFacts, ...reports });
  return report.aspects[0]?.indicators[0]?.signals ?? [];
}

describe('coverage module', () => {
  it('measures line coverage within a package', () => {
    const files = [
      { path: 'a/x.ts', found: 4, hit: 3, uncovered: [4], covered: [1, 2, 3] },
      { path: 'b/y.ts', found: 2, hit: 0, uncovered: [1, 2], covered: [] },
    ];
    const input = {
      outputs: new Map([['lcov-coverage', files]]),
      facts: noFacts,
      ecosystems: [],
      config: undefined,
    };
    expect(lineCoverage.metric?.within?.(input, (path) => path.startsWith('a/'))).toBe(75);
    expect(lineCoverage.metric?.within?.(input, (path) => path.startsWith('c/'))).toBeUndefined();
  });

  it('reports line coverage as a metric and files with gaps as signals', async () => {
    const report = await runCheck({
      modules: [coverage],
      fs,
      facts: noFacts,
      ...reportsOf({ 'tolva-coverage': records }),
      history: new Map([['coverage/lines', [60]]]),
    });
    const indicator = report.aspects[0]?.indicators[0];
    expect(indicator).toMatchObject({
      id: 'coverage/lines',
      direction: 'up',
      unit: '%',
      value: 40,
      target: 100,
      best: 60,
      drawdown: 20,
      status: 'breach',
    });
    expect(indicator?.signals.map((s) => [s.target.id, s.location?.startLine, s.message])).toEqual([
      ['src/a.ts', 2, '2 of 3 lines uncovered: 2-3'],
      ['src/b.ts', 5, '1 of 2 lines uncovered: 5'],
    ]);
  });

  it('puts the least-covered file first, with its uncovered ranges', async () => {
    const files = [
      { path: 'src/big.ts', found: 100, hit: 50, uncovered: [1, 2, 3, 9], covered: [] },
      { path: 'src/small.ts', found: 4, hit: 1, uncovered: [1, 2, 4], covered: [3] },
    ];
    const signals = await signalsOf(files);
    expect(signals.map((s) => [s.target.id, s.value.ranges])).toEqual([
      [
        'src/small.ts',
        [
          [1, 2],
          [4, 4],
        ],
      ],
      [
        'src/big.ts',
        [
          [1, 3],
          [9, 9],
        ],
      ],
    ]);
  });

  it('asks an agent for tests of one file at a time, re-measured from tolva-coverage', () => {
    const policy = lineCoverage.agentFix;
    expect(policy).toMatchObject({ changes: 'tests', batch: 1, remeasure: 'tolva-coverage' });
    expect(lineCoverage.brief).toContain('Change only test files');
    const signal = (uncovered: number) => ({ value: { uncovered } }) as unknown as Signal;
    expect(policy?.improved?.(signal(3), signal(2))).toBe(true);
    expect(policy?.improved?.(signal(3), signal(3))).toBe(false);
  });

  it('skips the module when the artifact is missing', async () => {
    const report = await runCheck({ modules: [coverage], fs, facts: noFacts });
    expect(report).toEqual({
      aspects: [],
      modules: [{ id: 'coverage', status: 'skipped', reason: 'missing artifact tolva-coverage' }],
    });
  });

  it('omits the indicator when the artifact has no measurable lines', async () => {
    const reports = reportsOf({ 'tolva-coverage': [] });
    expect(
      (await runCheck({ modules: [coverage], fs, facts: noFacts, ...reports })).aspects,
    ).toEqual([]);
  });
});
