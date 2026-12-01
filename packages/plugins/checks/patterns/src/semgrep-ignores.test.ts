import { describe, expect, it } from 'vitest';
import { semgrepIgnores } from './semgrep-ignores.ts';

describe('semgrepIgnores', () => {
  it('lists each pattern but comments and blank lines', () => {
    const content = '# generated\n\nvendor/\n:include .gitignore\n  tests/fixtures  \n';
    expect(semgrepIgnores.entries(content, '.semgrepignore')).toEqual([
      'vendor/',
      ':include .gitignore',
      'tests/fixtures',
    ]);
  });
});
