import { runCheck } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { noFacts } from '../check.fixtures.ts';
import { memoryFs } from '../fs.fixtures.ts';
import { reportsOf } from '../reports.fixtures.ts';
import { coverage } from './index.ts';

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

const fs = memoryFs({ 'src/a.ts': '', 'src/b.ts': '' });

describe('coverage module', () => {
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
    const reports = reportsOf({ 'tolva-coverage': [] });
    expect(
      (await runCheck({ modules: [coverage], fs, facts: noFacts, ...reports })).aspects,
    ).toEqual([]);
  });
});
