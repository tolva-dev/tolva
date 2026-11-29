import { runCheck, staticArtifacts } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { noFacts } from '../check.fixtures.ts';
import { memoryFs } from '../fs.fixtures.ts';
import { coverage } from './index.ts';
import { parseLcov, relativeTo } from './lcov.ts';

const lcov = [
  'TN:',
  'SF:/home/runner/work/app/app/src/a.ts',
  'DA:1,1',
  'DA:2,0',
  'DA:3,0',
  'LF:3',
  'LH:1',
  'end_of_record',
  'SF:src/b.ts',
  'DA:1,1',
  'DA:5,0',
  'end_of_record',
  'SF:/elsewhere/vendor.ts',
  'DA:1,0',
  'end_of_record',
].join('\n');

const fs = memoryFs({ 'src/a.ts': '', 'src/b.ts': '' });

describe('coverage module', () => {
  it('reports line coverage as a metric and files with gaps as signals', async () => {
    const artifacts = staticArtifacts({
      'tolva-coverage': { 'lcov.info': lcov, 'other.txt': 'x' },
    });
    const report = await runCheck({
      modules: [coverage],
      fs,
      facts: noFacts,
      artifacts,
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
      ['src/a.ts', 2, '2 of 3 lines uncovered'],
      ['src/b.ts', 5, '1 of 2 lines uncovered'],
    ]);
  });

  it('skips the module when the artifact is missing', async () => {
    const report = await runCheck({ modules: [coverage], fs, facts: noFacts });
    expect(report).toEqual({
      aspects: [],
      modules: [{ id: 'coverage', status: 'skipped', reason: 'missing artifact tolva-coverage' }],
    });
  });

  it('omits the indicator when the artifact has no measurable lines', async () => {
    const artifacts = staticArtifacts({ 'tolva-coverage': { 'lcov.info': '' } });
    expect(
      (await runCheck({ modules: [coverage], fs, facts: noFacts, artifacts })).aspects,
    ).toEqual([]);
  });
});

describe('lcov', () => {
  it('derives totals from DA lines when LF and LH are absent', () => {
    expect(parseLcov('SF:x\nDA:1,2\nDA:2,0\nend_of_record')).toEqual([
      { path: 'x', found: 2, hit: 1, uncovered: [2], covered: [1] },
    ]);
  });

  it('maps absolute and Windows paths onto repository files', () => {
    const files = new Set(['src/a.ts']);
    expect(relativeTo('/ci/work/repo/src/a.ts', files)).toBe('src/a.ts');
    expect(relativeTo('C:\\work\\repo\\src\\a.ts', files)).toBe('src/a.ts');
    expect(relativeTo('/nope.ts', files)).toBeUndefined();
  });
});
