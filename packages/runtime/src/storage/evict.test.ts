import { describe, expect, it } from 'vitest';
import { evictions, type Budget } from './evict.ts';

const now = 100_000;
const entry = (path: string, bytes: number, ageMs: number) => ({
  path,
  bytes,
  mtimeMs: now - ageMs,
});
const entries = [entry('a', 40, 10), entry('b', 30, 20), entry('c', 20, 30), entry('d', 10, 5_000)];

describe('evictions', () => {
  it.each<[string, Budget, string[]]>([
    ['nothing without limits', {}, []],
    ['entries older than the age limit', { maxAgeMs: 1_000 }, ['d']],
    ['nothing while within the size limit', { maxBytes: 100 }, []],
    ['the least recently written over the size limit', { maxBytes: 80 }, ['c', 'd']],
    ['down to 90% of the size limit', { maxBytes: 70 }, ['b', 'c', 'd']],
    ['expired ones first, then by size', { maxAgeMs: 25, maxBytes: 45 }, ['c', 'd', 'b']],
    ['an entry larger than the whole budget', { maxBytes: 30 }, ['a', 'b', 'c', 'd']],
  ])('removes %s', (_, budget, expected) => {
    expect(
      evictions(entries, budget, now)
        .map((each) => each.path)
        .toSorted(),
    ).toEqual(expected.toSorted());
  });
});
