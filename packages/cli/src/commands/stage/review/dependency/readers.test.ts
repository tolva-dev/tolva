import { describe, expect, it } from 'vitest';
import { builtins } from '../../../../runtime/builtins/index.ts';
import { noUpdateDetail, updateReaders } from './readers.ts';

describe('updateReaders', () => {
  it('lists the ecosystem readers before the CI ones', () => {
    expect(updateReaders(builtins).map((reader) => reader.ecosystem)).toEqual([
      'npm',
      'pip',
      'bundler',
      'gomod',
      'maven',
      'sbt',
      'composer',
      'cargo',
      'nuget',
      'swift',
      'pub',
      'mix',
      'vcpkg',
      'conan',
      'gitsubmodule',
      'docker',
      'github-actions',
    ]);
  });
});

describe('noUpdateDetail', () => {
  it.each([
    [
      updateReaders(builtins),
      'tolva reads npm, PyPI, RubyGems, Go modules, Maven Central, sbt, Packagist, crates.io, NuGet, SwiftPM, pub.dev, hex.pm, vcpkg, ConanCenter, git submodules, Docker images, and GitHub Actions updates.',
    ],
    [updateReaders(builtins).slice(0, 2), 'tolva reads npm and PyPI updates.'],
    [[], 'No dependency update reader is registered.'],
  ])('names what tolva reads', (readers, expected) => {
    expect(noUpdateDetail(readers)).toBe(expected);
  });
});
