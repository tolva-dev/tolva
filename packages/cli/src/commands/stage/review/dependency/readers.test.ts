import { describe, expect, it } from 'vitest';
import { builtins } from '../../../../runtime/builtins/index.ts';
import { noUpdateReason, updateReaders } from './readers.ts';

describe('updateReaders', () => {
  it('lists the ecosystem readers before the CI ones', () => {
    expect(updateReaders(builtins).map((reader) => reader.ecosystem)).toEqual([
      'npm',
      'github-actions',
    ]);
  });
});

describe('noUpdateReason', () => {
  it.each([
    [updateReaders(builtins), 'no npm or GitHub Actions update found'],
    [[], 'no readable dependency update found'],
  ])('names what tolva reads', (readers, expected) => {
    expect(noUpdateReason(readers)).toBe(expected);
  });
});
