import { describe, expect, it } from 'vitest';
import { isPermutation, rankDigest, ranked, rankEnabled, rankMax, tiedLead } from './rank.ts';

describe('tiedLead', () => {
  const tie = (item: { id: string; p: number }) => item.p;
  const items = (...ps: number[]) => ps.map((p, at) => ({ id: `c${at}`, p }));

  it.each([
    ['no items', items(), 10, []],
    ['one item', items(3), 10, []],
    ['no tie at the top', items(3, 2, 2), 10, []],
    ['a tie at the top', items(3, 3, 2), 10, ['c0', 'c1']],
    ['everything tied', items(1, 1, 1), 10, ['c0', 'c1', 'c2']],
    ['a tie cut to the maximum', items(1, 1, 1), 2, ['c0', 'c1']],
    ['a maximum of one', items(1, 1), 1, []],
  ])('gives %s', (_name, list, max, ids) => {
    expect(tiedLead(list, tie, max).map((item) => item.id)).toEqual(ids);
  });
});

describe('isPermutation', () => {
  it.each([
    [['a', 'b'], ['b', 'a'], true],
    [['a', 'b'], ['a'], false],
    [['a', 'b'], ['a', 'b', 'c'], false],
    [['a', 'b'], ['a', 'a'], false],
    [['a', 'b'], ['a', 'c'], false],
  ])('%j reordered as %j is %s', (ids, order, valid) => {
    expect(isPermutation(ids, order)).toBe(valid);
  });
});

describe('ranked', () => {
  const sorted = ['a', 'b', 'c', 'd'];

  it.each([
    ['keeps the deterministic order without a fact', undefined, ['a', 'b', 'c', 'd']],
    ['puts what the fact orders first', ['b', 'a'], ['b', 'a', 'c', 'd']],
    ['ignores ids it no longer has', ['x', 'c', 'a'], ['c', 'a', 'b', 'd']],
  ])('%s', (_name, order, expected) => {
    const fact = order && { digest: 'd', order };
    expect(ranked(sorted, (id) => id, fact)).toEqual(expected);
  });
});

describe('rank policy and digest', () => {
  it('is off until a use is enabled, with ten candidates at most by default', () => {
    expect(rankEnabled(undefined, 'improve')).toBe(false);
    expect(rankEnabled({ improve: false }, 'improve')).toBe(false);
    expect(rankEnabled({ improve: true }, 'improve')).toBe(true);
    expect(rankEnabled({ improve: true }, 'triage')).toBe(false);
    expect(rankMax(undefined)).toBe(10);
    expect(rankMax({ max: 4 })).toBe(4);
  });

  it('changes the digest with the use, the purpose, or any fact', () => {
    const candidates = [{ id: 'a', facts: { weight: 'high' } }];
    const digest = rankDigest('improve', 'p', candidates);
    expect(rankDigest('improve', 'p', [{ id: 'a', facts: { weight: 'high' } }])).toBe(digest);
    expect(rankDigest('triage', 'p', candidates)).not.toBe(digest);
    expect(rankDigest('improve', 'q', candidates)).not.toBe(digest);
    expect(rankDigest('improve', 'p', [{ id: 'a', facts: { weight: 'low' } }])).not.toBe(digest);
  });
});
