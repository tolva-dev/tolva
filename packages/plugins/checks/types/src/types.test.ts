import { describe, expect, it } from 'vitest';
import type { Ecosystem } from '@tolva/core';
import { signalsOf } from '@tolva/core/testing';
import { types } from './index.ts';

const toy: Ecosystem = {
  id: 'toy',
  sourceExtensions: ['toy', 'untyped'],
  typeEscapes: [
    {
      language: 'toy',
      extensions: ['toy'],
      code: /:\s*dyn\b/,
      directive: /@nocheck/,
      comment: '%',
    },
  ],
};
const facts = { languages: ['toy'] };

describe('types module', () => {
  it('counts escapes per file outside comments, strings, tests, and generated code', async () => {
    const files = {
      'src/a.toy': 'x: dyn = 1\n% @nocheck\ny = 2\nz: dyn = 3 % ok: dyn\n',
      'src/b.toy': 's = ": dyn"\n% note: dyn here\n * also: dyn\n',
      'src/c.untyped': 'x: dyn = 1\n',
      'src/a.test.toy': 'x: dyn = 1\n',
      'dist/a.toy': 'x: dyn = 1\n',
    };
    const signals = await signalsOf(types, files, facts, [toy]);
    expect(signals.map((s) => [s.location?.path, s.value.count, s.location?.startLine])).toEqual([
      ['src/a.toy', 3, 1],
    ]);
    expect(signals[0]?.fixable).toBe('agent');
  });

  it('applies to the languages the ecosystems declare escapes for', async () => {
    const files = { 'a.toy': 'x: dyn' };
    expect(await signalsOf(types, files, { languages: ['other'] }, [toy])).toEqual([]);
    expect(await signalsOf(types, files, facts)).toEqual([]);
  });
});
