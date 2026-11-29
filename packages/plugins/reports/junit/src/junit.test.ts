import { describe, expect, it } from 'vitest';
import { junit } from './index.ts';
import { parseJunit } from './junit.ts';

const xml = `<?xml version="1.0" encoding="UTF-8" ?>
<testsuites>
  <testsuite name="src/a.test.ts">
    <testcase classname="src/a.test.ts" name="a &gt; waits a lot" time="7.25"></testcase>
    <testcase classname="AuthSpec" name="logs in" file="spec/auth_spec.rb" time="12"/>
  </testsuite>
</testsuites>`;

describe('JUnit', () => {
  it('parses test cases with decoded names, files, and durations', () => {
    expect(parseJunit(xml)).toEqual([
      {
        name: 'a > waits a lot',
        classname: 'src/a.test.ts',
        file: undefined,
        seconds: 7.25,
        failed: false,
        retried: false,
      },
      {
        name: 'logs in',
        classname: 'AuthSpec',
        file: 'spec/auth_spec.rb',
        seconds: 12,
        failed: false,
        retried: false,
      },
    ]);
  });

  it('marks failed and retried test cases', () => {
    const report = [
      '<testsuite>',
      '  <testcase classname="n" name="fetches"><flakyFailure message="timeout"/></testcase>',
      '  <testcase classname="c" name="ticks"><failure message="off by one"/></testcase>',
      '  <testcase classname="e" name="errs"><error message="boom"/></testcase>',
      '</testsuite>',
    ].join('\n');
    expect(parseJunit(report).map((test) => [test.name, test.failed, test.retried])).toEqual([
      ['fetches', false, true],
      ['ticks', true, false],
      ['errs', true, false],
    ]);
  });

  it('reads the XML files of the tests artifact', () => {
    expect(junit.artifact).toBe('tolva-tests');
    expect([junit.sniff('junit.xml', xml), junit.sniff('notes.txt', 'x')]).toEqual([true, false]);
  });
});
