import { describe, expect, it } from 'vitest';
import type { Judged } from '../judgment/verdicts.ts';
import { capAnnotations, checkRunAsStatus, findingAnnotations } from './check-run.ts';
import { writeOf } from './writes.fixtures.ts';

function judged(overrides: Partial<Judged>): Judged {
  return {
    ...{ check: 'secrets', kind: 'secret', severity: 'high', subject: 'a.ts' },
    ...{ message: 'leak', fingerprint: 'fp', effect: 'block' },
    ...overrides,
  };
}

const annotation = { path: 'a.ts', line: 1, severity: 'low' as const, message: 'm' };
const run = writeOf('check-run', {
  ...{ sha: 'h1', name: 'tolva/review', conclusion: 'pending', title: 'tolva review: pending' },
  ...{ summary: 'report', annotations: [annotation, annotation, annotation] },
});

describe('findingAnnotations', () => {
  it.each<[string, Judged[], unknown[]]>([
    ['nothing without findings', [], []],
    ['nothing without a line', [judged({ evidence: { path: 'a.ts' } })], []],
    ['nothing without a path', [judged({ evidence: { line: 3 } })], []],
    [
      'a finding on its line',
      [judged({ evidence: { path: 'a.ts', line: 3 } })],
      [{ path: 'a.ts', line: 3, severity: 'high', title: 'secrets', message: 'leak' }],
    ],
    [
      'blocking findings first',
      [
        judged({ effect: 'inform', evidence: { path: 'i.ts', line: 1 } }),
        judged({ effect: 'decide', evidence: { path: 'd.ts', line: 1 } }),
        judged({ effect: 'block', evidence: { path: 'b.ts', line: 1 } }),
      ],
      ['b.ts', 'd.ts', 'i.ts'].map((path) => expect.objectContaining({ path })),
    ],
  ])('gives %s', (_, findings, annotations) => {
    expect(findingAnnotations(findings)).toEqual(annotations);
  });
});

describe('checkRunAsStatus', () => {
  it('posts the conclusion under the name, with the title as the description', () => {
    expect(checkRunAsStatus(run)).toEqual({
      ...run,
      kind: 'status',
      payload: {
        sha: 'h1',
        context: 'tolva/review',
        state: 'pending',
        description: 'tolva review: pending',
      },
    });
  });
});

describe('capAnnotations', () => {
  it.each([
    [undefined, 3],
    [5, 3],
    [2, 2],
  ])('keeps at most %s annotations', (limit, kept) => {
    expect(capAnnotations(run, limit).payload.annotations).toHaveLength(kept);
  });
});
