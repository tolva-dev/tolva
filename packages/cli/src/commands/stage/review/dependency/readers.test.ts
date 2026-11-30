import { describe, expect, it } from 'vitest';
import { builtins } from '../../../../runtime/builtins/index.ts';
import { noUpdateReason, updateReaders } from './readers.ts';

describe('updateReaders', () => {
  it('lists the ecosystem readers before the CI ones', () => {
    expect(updateReaders(builtins).map((reader) => reader.ecosystem)).toEqual([
      'npm',
      'pip',
      'bundler',
      'gomod',
      'cargo',
      'docker',
      'github-actions',
    ]);
  });
});

describe('noUpdateReason', () => {
  it.each([
    [
      updateReaders(builtins),
      'no npm, PyPI, RubyGems, Go modules, crates.io, Docker images, or GitHub Actions update found',
    ],
    [updateReaders(builtins).slice(0, 2), 'no npm or PyPI update found'],
    [[], 'no readable dependency update found'],
  ])('names what tolva reads', (readers, expected) => {
    expect(noUpdateReason(readers)).toBe(expected);
  });
});
