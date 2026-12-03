import { describe, expect, it } from 'vitest';
import { runCheck, type Ecosystem } from '@tolva/core';
import { memoryFs, noFacts } from '@tolva/core/testing';
import { types } from './index.ts';

const toy: Ecosystem = {
  id: 'toy',
  sourceExtensions: ['toy'],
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

async function coverage(files: Record<string, string>) {
  const facts = { ...noFacts, languages: ['toy'] };
  const report = await runCheck({
    modules: [types],
    fs: memoryFs(files),
    facts,
    ecosystems: [toy],
  });
  const indicator = report.aspects
    .flatMap((aspect) => aspect.indicators)
    .find((each) => each.id === 'types/coverage');
  return indicator && [indicator.value, indicator.unit, indicator.direction];
}

describe('types/coverage', () => {
  it('is the share of code lines without an escape; a directive line counts as one', async () => {
    const files = {
      'src/a.toy': 'x: dyn = 1\n% @nocheck\ny = 2\n\n% a comment\nz = 3\n',
      'src/b.toy': 'a = 1\nb = 2\nc = 3\nd = ": dyn"\n',
      'src/a.test.toy': 'x: dyn = 1\n',
    };
    expect(await coverage(files)).toEqual([75, '%', 'up']);
  });

  it('has no value without code lines', async () => {
    expect(await coverage({ 'src/a.toy': '% only a comment\n' })).toBeUndefined();
  });
});
