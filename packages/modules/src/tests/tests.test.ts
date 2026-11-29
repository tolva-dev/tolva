import { runCheck, type TestCase } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { noFacts } from '../check.fixtures.ts';
import { memoryFs } from '../fs.fixtures.ts';
import { reportsOf } from '../reports.fixtures.ts';
import { tests } from './index.ts';

const testCase = (classname: string, name: string, more: Partial<TestCase> = {}): TestCase => ({
  name,
  classname,
  file: undefined,
  seconds: 0,
  failed: false,
  retried: false,
  ...more,
});

const cases = [
  testCase('src/a.test.ts', 'a > waits a lot', { seconds: 7.25 }),
  testCase('src/a.test.ts', 'a > is quick', { seconds: 0.01 }),
  testCase('AuthSpec', 'logs in', { file: 'spec/auth_spec.rb', seconds: 12 }),
  testCase('Legacy', 'no file', { seconds: 6 }),
];

async function signals(config?: object) {
  const report = await runCheck({
    modules: [tests],
    fs: memoryFs({}),
    facts: noFacts,
    ...reportsOf({ 'tolva-tests': cases }),
    ...(config && { config: { tests: config } }),
  });
  return report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals));
}

describe('tests module', () => {
  it('reports tests slower than five seconds, located by file or path-like class name', async () => {
    expect((await signals()).map((s) => [s.message, s.location?.path ?? null])).toEqual([
      ['no file takes 6.0s', null],
      ['logs in takes 12.0s', 'spec/auth_spec.rb'],
      ['a > waits a lot takes 7.3s', 'src/a.test.ts'],
    ]);
  });

  it('takes the threshold from the module config', async () => {
    expect((await signals({ slowSeconds: 10 })).map((s) => s.value.seconds)).toEqual([12]);
  });
});

describe('tests/flaky', () => {
  const report = [
    testCase('src/net.test.ts', 'fetches', { retried: true }),
    testCase('src/clock.test.ts', 'ticks', { failed: true }),
    testCase('src/fixed.test.ts', 'was fixed'),
    testCase('src/steady.test.ts', 'steady'),
  ];
  const entry = (failedTests?: string[]) => ({
    commit: 'c',
    recordedAt: '',
    values: {},
    ...(failedTests && { failedTests }),
  });

  it('reports retried tests and tests that fail, pass, and fail again across recorded runs', async () => {
    const records = [
      entry(['src/clock.test.ts > ticks', 'src/fixed.test.ts > was fixed']),
      entry(),
      entry([]),
    ];
    const result = await runCheck({
      modules: [tests],
      fs: memoryFs({}),
      facts: noFacts,
      records,
      ...reportsOf({ 'tolva-tests': report }),
    });
    const flaky = result.aspects.flatMap((a) => a.indicators).find((i) => i.id === 'tests/flaky');
    expect(flaky?.signals.map((s) => s.message)).toEqual([
      'ticks failed, passed, and failed again on the default branch',
      'fetches passed only after a retry',
    ]);
  });
});
