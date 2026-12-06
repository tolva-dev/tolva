import { describe, expect, it } from 'vitest';
import { configSections, flatten } from './config-tree.ts';

describe('flatten', () => {
  it.each([
    { value: undefined, leaves: [] },
    { value: { a: 1 }, leaves: [['a', 1]] },
    {
      value: { a: { b: { c: 2 } }, d: [1] },
      leaves: [
        ['a.b.c', 2],
        ['d', [1]],
      ],
    },
    { value: { a: {} }, leaves: [] },
  ])('$value', ({ value, leaves }) => {
    expect(flatten(value)).toEqual(leaves);
  });
});

describe('configSections', () => {
  it('shows each setting masked, and the problems first', () => {
    const shown = configSections(
      {
        source: 'c.yml',
        value: { serve: { token: 'x'.repeat(40) } },
        issues: [{ message: 'bad' }],
      },
      'none',
    ).html;
    expect(shown).toContain('c.yml: bad');
    expect(shown).toContain('<code>token</code>');
    expect(shown).not.toContain('xxxx');
  });
});
