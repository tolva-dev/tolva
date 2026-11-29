import { runCheck, staticArtifacts } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { noFacts } from '../check.fixtures.ts';
import { memoryFs } from '../fs.fixtures.ts';
import { tests } from './index.ts';
import { parseJunit } from './junit.ts';

const xml = `<?xml version="1.0" encoding="UTF-8" ?>
<testsuites>
  <testsuite name="src/a.test.ts">
    <testcase classname="src/a.test.ts" name="a &gt; waits a lot" time="7.25"></testcase>
    <testcase classname="src/a.test.ts" name="a &gt; is quick" time="0.01"/>
    <testcase classname="AuthSpec" name="logs in" file="spec/auth_spec.rb" time="12"/>
    <testcase classname="Legacy" name="no file" time="6"/>
  </testsuite>
</testsuites>`;

async function signals(config?: object) {
  const report = await runCheck({
    modules: [tests],
    fs: memoryFs({}),
    facts: noFacts,
    artifacts: staticArtifacts({ 'tolva-tests': { 'junit.xml': xml, 'notes.txt': 'x' } }),
    ...(config && { config: { tests: config } }),
  });
  return report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals));
}

describe('tests module', () => {
  it('parses JUnit test cases with decoded names', () => {
    expect(parseJunit(xml)[0]).toEqual({
      name: 'a > waits a lot',
      classname: 'src/a.test.ts',
      file: undefined,
      seconds: 7.25,
      failed: false,
      retried: false,
    });
  });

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
    '<testsuite>',
    '  <testcase classname="src/net.test.ts" name="fetches"><flakyFailure message="timeout"/></testcase>',
    '  <testcase classname="src/clock.test.ts" name="ticks"><failure message="off by one"/></testcase>',
    '  <testcase classname="src/fixed.test.ts" name="was fixed"/>',
    '  <testcase classname="src/steady.test.ts" name="steady"/>',
    '</testsuite>',
  ].join('\n');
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
      artifacts: staticArtifacts({ 'tolva-tests': { 'junit.xml': report } }),
    });
    const flaky = result.aspects.flatMap((a) => a.indicators).find((i) => i.id === 'tests/flaky');
    expect(flaky?.signals.map((s) => s.message)).toEqual([
      'ticks failed, passed, and failed again on the default branch',
      'fetches passed only after a retry',
    ]);
  });
});
