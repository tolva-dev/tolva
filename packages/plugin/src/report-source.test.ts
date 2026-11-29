import { describe, expect, it } from 'vitest';
import type { ArtifactSource } from './contract.ts';
import type { ReportFormat } from './providers.ts';
import { relativeTo, reportSource } from './report-source.ts';

const artifacts: ArtifactSource = {
  get: async (name) =>
    name === 'tolva-tests'
      ? new Map([
          ['a.json', '[{"name":"a"}]'],
          ['broken.json', '['],
          ['notes.txt', 'x'],
        ])
      : undefined,
};
const json: ReportFormat = {
  id: 'json',
  artifact: 'tolva-tests',
  sniff: (path) => path.endsWith('.json'),
  parse: (text) => JSON.parse(text) as unknown[],
};
const other: ReportFormat = { ...json, id: 'other', artifact: 'tolva-coverage' };

describe('reportSource', () => {
  it('parses the files a format of the artifact recognizes; a throw counts as none', async () => {
    expect(await reportSource(artifacts, [other, json]).read('tolva-tests')).toEqual([
      { name: 'a' },
    ]);
  });

  it('reads nothing from a missing artifact or one without a format', async () => {
    const reports = reportSource(artifacts, [other]);
    expect([await reports.read('tolva-coverage'), await reports.read('tolva-tests')]).toEqual([
      [],
      [],
    ]);
  });
});

describe('relativeTo', () => {
  it('maps absolute and Windows paths onto repository files', () => {
    const files = new Set(['src/a.ts']);
    expect(relativeTo('/ci/work/repo/src/a.ts', files)).toBe('src/a.ts');
    expect(relativeTo('C:\\work\\repo\\src\\a.ts', files)).toBe('src/a.ts');
    expect(relativeTo('/nope.ts', files)).toBeUndefined();
  });
});
