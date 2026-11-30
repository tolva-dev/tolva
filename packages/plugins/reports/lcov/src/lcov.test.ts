import { describe, expect, it } from 'vitest';
import { lcov } from './index.ts';
import { parseLcov } from './lcov.ts';

describe('lcov', () => {
  it('parses one record per source file, totals from LF and LH', () => {
    const text = [
      'TN:',
      'SF:/home/runner/work/app/app/src/a.ts',
      'DA:1,1',
      'DA:2,0',
      'DA:3,0',
      'LF:3',
      'LH:1',
      'end_of_record',
    ].join('\n');
    expect(parseLcov(text)).toEqual([
      {
        path: '/home/runner/work/app/app/src/a.ts',
        found: 3,
        hit: 1,
        uncovered: [2, 3],
        covered: [1],
      },
    ]);
  });

  it('derives totals from DA lines when LF and LH are absent', () => {
    expect(parseLcov('SF:x\nDA:1,2\nDA:2,0\nend_of_record')).toEqual([
      { path: 'x', found: 2, hit: 1, uncovered: [2], covered: [1] },
    ]);
  });

  it('recognizes .info and .lcov files of the coverage artifact', () => {
    expect(lcov.artifact).toBe('tolva-coverage');
    expect(
      ['lcov.info', 'coverage/lcov/app.lcov', 'other.txt'].map((path) => lcov.sniff(path, 'SF:x')),
    ).toEqual([true, true, false]);
  });
});
