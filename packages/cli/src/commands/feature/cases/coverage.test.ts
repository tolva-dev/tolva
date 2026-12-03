import { claimCasesSchema } from '@tolva/core';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { casesContent } from './coverage.ts';

const added = [{ claim: 'B', run: 'node b.js' }];

describe('casesContent', () => {
  it.each([
    ['a new file', undefined, ['B'], '# Drafted by tolva'],
    [
      'an owner list, appended as written',
      '# mine\n- { claim: A, run: a }',
      ['A', 'B'],
      '# mine\n',
    ],
    ['a flow list, rewritten whole', '[{ claim: A, run: a }]\n', ['A', 'B'], '# Drafted by tolva'],
    ['an empty file', '', ['B'], ''],
  ])('keeps every case for %s', (_, existing, claims, start) => {
    const content = casesContent(existing, added);
    expect(content.startsWith(start)).toBe(true);
    expect(claimCasesSchema.parse(parse(content)).map((each) => each.claim)).toEqual(claims);
  });
});
