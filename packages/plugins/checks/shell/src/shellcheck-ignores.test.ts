import { describe, expect, it } from 'vitest';
import { shellcheckIgnores } from './shellcheck-ignores.ts';

describe('shellcheckIgnores', () => {
  it('lists each disabled check', () => {
    const content = '# local\nexternal-sources=true\ndisable=SC2086, SC1091\ndisable=all\n';
    expect(shellcheckIgnores.entries(content, '.shellcheckrc')).toEqual([
      'disable=SC2086',
      'disable=SC1091',
      'disable=all',
    ]);
  });
});
