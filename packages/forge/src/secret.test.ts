import { describe, expect, it } from 'vitest';
import { sameSecret } from './secret.ts';

describe('sameSecret', () => {
  it.each([
    { given: 's3cret', expected: 's3cret', same: true },
    { given: 's3cre', expected: 's3cret', same: false },
    { given: 'S3CRET', expected: 's3cret', same: false },
    { given: undefined, expected: 's3cret', same: false },
    { given: '', expected: '', same: false },
  ])('$given against $expected is $same', ({ given, expected, same }) => {
    expect(sameSecret(given, expected)).toBe(same);
  });
});
