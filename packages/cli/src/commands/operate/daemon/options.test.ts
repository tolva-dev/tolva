import { describe, expect, it } from 'vitest';
import { parseLoops, parsePositive, parseSeconds } from './options.ts';

describe('daemon options', () => {
  it.each([
    [undefined, 7],
    ['3', 3],
  ])('reads a positive integer from %s', (value, expected) => {
    expect(parsePositive('jobs', value, 7)).toBe(expected);
  });

  it.each(['0', '1.5', 'x'])('refuses %s as a positive integer', (value) => {
    expect(() => parsePositive('jobs', value, 7)).toThrow('--jobs must be a positive integer');
  });

  it.each([
    [undefined, 30],
    ['0', 0],
    ['2.5', 2.5],
  ])('reads seconds from %s', (value, expected) => {
    expect(parseSeconds('poll', value, 30)).toBe(expected);
  });

  it.each(['-1', 'x', 'Infinity'])('refuses %s as seconds', (value) => {
    expect(() => parseSeconds('poll', value, 30)).toThrow('--poll must be a number of seconds');
  });

  it('defaults the loops and reads a list', () => {
    expect(parseLoops(undefined)).toEqual(['record', 'review', 'revise', 'land']);
    expect(parseLoops('land, learn')).toEqual(['land', 'learn']);
  });
});
