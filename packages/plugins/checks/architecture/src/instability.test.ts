import { describe, expect, it } from 'vitest';
import { graphFile } from './graph.fixtures.ts';
import { averageInstability } from './instability.ts';

describe('averageInstability', () => {
  it.each([
    ['no files', [], undefined],
    [
      'no imports across a border',
      [graphFile('a/x.ts', ['a/y.ts']), graphFile('a/y.ts')],
      undefined,
    ],
    [
      'one way between two directories',
      [graphFile('a/x.ts', ['b/y.ts']), graphFile('b/y.ts')],
      0.5,
    ],
    [
      'a root file importing two directories',
      [
        graphFile('main.ts', ['a/x.ts', 'b/y.ts']),
        graphFile('a/x.ts', ['b/y.ts']),
        graphFile('b/y.ts'),
      ],
      0.5,
    ],
  ])('%s', (_, files, expected) => {
    expect(averageInstability(files)).toBe(expected);
  });
});
