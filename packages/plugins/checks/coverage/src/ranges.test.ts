import { describe, expect, it } from 'vitest';
import { describeRanges, rangesOf, type LineRange } from './ranges.ts';

const singles = (count: number) => Array.from({ length: count }, (_, i): LineRange => [i, i]);

describe('rangesOf', () => {
  it.each<[number[], LineRange[]]>([
    [[], []],
    [[4], [[4, 4]]],
    [
      [3, 2, 7, 2, 8, 10],
      [
        [2, 3],
        [7, 8],
        [10, 10],
      ],
    ],
  ])('folds %j into %j', (lines, ranges) => {
    expect(rangesOf(lines)).toEqual(ranges);
  });
});

describe('describeRanges', () => {
  it.each<[LineRange[], string]>([
    [
      [
        [2, 3],
        [7, 7],
      ],
      '2-3, 7',
    ],
    [singles(10), '0, 1, 2, 3, 4, 5, 6, 7 and 2 more'],
  ])('describes %j as %s', (ranges, text) => {
    expect(describeRanges(ranges)).toBe(text);
  });
});
