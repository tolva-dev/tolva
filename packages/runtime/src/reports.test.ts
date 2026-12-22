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
      ['tolva-bench', 'tolva-bench'],
      ['pnpm-licenses', 'tolva-sbom'],
      ['pip-inspect', 'tolva-sbom'],
      ['gem-metadata', 'tolva-sbom'],
      ['go-coverprofile', 'tolva-coverage'],
      ['go-module-licenses', 'tolva-sbom'],
      ['jacoco', 'tolva-coverage'],
      ['cargo-metadata', 'tolva-sbom'],
    ]);
  });

  it('reads every coverage format of the artifact, ignoring other files', async () => {
    const artifacts = staticArtifacts({
      'tolva-coverage': {
        'lcov.info': 'SF:src/a.ts\nDA:1,1\nend_of_record',
        'coverage.xml': '<coverage><class filename="b.py"><line number="2" hits="0"/></class>',
        'cover.out': 'mode: set\nexample.com/m/c.go:3.1,4.2 1 1\n',
        'jacoco.xml':
          '<report name="r"><package name="d"><sourcefile name="E.java"><line nr="5" mi="1" ci="0"/></sourcefile></package></report>',
        'junit.xml': '<testsuites/>',
        'notes.txt': 'x',
      },
    });
    const records = await reportsIn(artifacts, builtins.reports).read('tolva-coverage');
    expect(records.map((record) => [record.path, record.found, record.hit])).toEqual([
      ['src/a.ts', 1, 1],
      ['b.py', 1, 0],
      ['example.com/m/c.go', 2, 2],
      ['d/E.java', 1, 0],
    ]);
  });
});
