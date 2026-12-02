import { describe, expect, it } from 'vitest';
import { partDeltas, partLimit, withoutParts } from './parts.ts';
import type { CheckReport } from './check.ts';

describe('partDeltas', () => {
  it.each([
    ['a changed part', { a: 3 }, { a: 5 }, [{ key: 'a', base: 3, head: 5, delta: 2 }]],
    ['a new part', {}, { b: 4 }, [{ key: 'b', base: null, head: 4, delta: 4 }]],
    ['a removed part', { c: 2 }, {}, [{ key: 'c', base: 2, head: null, delta: -2 }]],
    ['an unchanged part', { d: 1 }, { d: 1 }, []],
  ])('keeps %s', (_, base, head, expected) => {
    expect(partDeltas(base, head)).toEqual(expected);
  });

  it('orders by the largest change and keeps at most the limit', () => {
    const head = Object.fromEntries(
      Array.from({ length: partLimit + 5 }, (_, n) => [`f${n}`, n + 1]),
    );
    const deltas = partDeltas({}, head);
    expect(deltas).toHaveLength(partLimit);
    expect(deltas[0]).toMatchObject({ key: `f${partLimit + 4}` });
  });
});

describe('withoutParts', () => {
  it('drops every breakdown', () => {
    const indicator = { id: 'x', parts: { a: 1 } };
    const report = { modules: [], aspects: [{ id: 'maintainability', indicators: [indicator] }] };
    const stripped = withoutParts(report as unknown as CheckReport);
    expect(stripped.aspects[0]?.indicators[0]).toEqual({ id: 'x' });
  });
});
