import { staticArtifacts } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { builtins } from './builtins/index.ts';
import { reportsIn } from './reports.ts';

describe('built-in report formats', () => {
  it('registers one format per CI contract file format', () => {
    expect(builtins.reports.map((format) => [format.id, format.artifact])).toEqual([
      ['lcov', 'tolva-coverage'],
      ['cobertura', 'tolva-coverage'],
      ['junit', 'tolva-tests'],
      ['sarif', 'tolva-findings'],
      ['cyclonedx', 'tolva-sbom'],
      ['pnpm-licenses', 'tolva-sbom'],
    ]);
  });

  it('reads lcov and Cobertura files of the coverage artifact, ignoring other files', async () => {
    const artifacts = staticArtifacts({
      'tolva-coverage': {
        'lcov.info': 'SF:src/a.ts\nDA:1,1\nend_of_record',
        'coverage.xml': '<coverage><class filename="b.py"><line number="2" hits="0"/></class>',
        'junit.xml': '<testsuites/>',
        'notes.txt': 'x',
      },
    });
    const records = await reportsIn(artifacts, builtins.reports).read('tolva-coverage');
    expect(records.map((record) => [record.path, record.found, record.hit])).toEqual([
      ['src/a.ts', 1, 1],
      ['b.py', 1, 0],
    ]);
  });
});
