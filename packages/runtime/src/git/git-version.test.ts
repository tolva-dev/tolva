import { describe, expect, it } from 'vitest';
import { atLeast241 } from './git-version.ts';

describe('atLeast241', () => {
  it.each([
    ['git version 2.43.0', true],
    ['git version 2.41.0.windows.1', true],
    ['git version 3.0.0', true],
    ['git version 2.40.1', false],
    ['git version 1.9.5', false],
    ['unknown', false],
  ])('reads %s as %s', (output, expected) => {
    expect(atLeast241(output)).toBe(expected);
  });
});
