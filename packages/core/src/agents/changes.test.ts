import { describe, expect, it } from 'vitest';
import { changesVsDiff, hasMismatch } from './changes.ts';

const listed = (...paths: string[]) => paths.map((path) => ({ path, why: 'w' }));

describe('changesVsDiff', () => {
  it.each([
    ['agreeing lists', listed('a.ts'), ['a.ts'], [], [], false],
    ['an unlisted change', listed('a.ts'), ['a.ts', 'b.ts'], ['b.ts'], [], true],
    ['a listed file left unchanged', listed('a.ts', 'c.ts', 'c.ts'), ['a.ts'], [], ['c.ts'], true],
    ['an empty report', [], ['a.ts'], ['a.ts'], [], true],
  ])('reports %s', (_, changes, changed, unlisted, unchanged, mismatch) => {
    const found = changesVsDiff(changes, changed);
    expect(found).toEqual({ unlisted, unchanged });
    expect(hasMismatch(found)).toBe(mismatch);
  });
});
