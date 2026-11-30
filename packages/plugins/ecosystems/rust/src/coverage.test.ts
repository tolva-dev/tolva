import type { RepoFacts } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { llvmCovCoverageCommand } from './coverage.ts';

const facts = (...packageManagers: string[]): RepoFacts => ({
  languages: ['rust'],
  packageManagers,
  testRunners: [],
  ci: [],
});
const noFiles = { read: async () => undefined, glob: async () => [] };

describe('cargo-llvm-cov coverage command', () => {
  it.each([
    ['a locked Cargo project', facts('cargo'), true],
    ['no Cargo.lock', facts(), false],
  ])('applies to %s', async (_, repoFacts, applies) => {
    expect(await llvmCovCoverageCommand.applies(repoFacts, noFiles)).toBe(applies);
  });

  it('runs cargo-llvm-cov directly, so a missing install skips it', () => {
    expect(llvmCovCoverageCommand.commands('/tmp/out', facts('cargo'))).toEqual([
      {
        command: 'cargo-llvm-cov',
        args: ['llvm-cov', '--locked', '--lcov', '--output-path', '/tmp/out/lcov.info'],
      },
    ]);
  });
});
