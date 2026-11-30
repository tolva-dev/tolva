import type { FileSystem, RepoFacts } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { simplecovCoverageCommand } from './coverage.ts';

const facts = (...testRunners: string[]): RepoFacts => ({
  languages: ['ruby'],
  packageManagers: ['bundler'],
  testRunners,
  ci: [],
});

const gemfile = (...gems: string[]): FileSystem => ({
  read: async (path) =>
    path === 'Gemfile' ? gems.map((gem) => `gem '${gem}'`).join('\n') : undefined,
  glob: async () => [],
});

describe('simplecov coverage command', () => {
  it.each([
    ['rspec with simplecov-lcov', facts('rspec'), gemfile('simplecov', 'simplecov-lcov'), true],
    [
      'rspec in the Gemfile with simplecov-cobertura',
      facts(),
      gemfile('rspec', 'simplecov-cobertura'),
      true,
    ],
    ['simplecov without a formatter', facts('rspec'), gemfile('simplecov'), false],
    ['no rspec', facts(), gemfile('minitest', 'simplecov-lcov'), false],
  ])('applies to %s', async (_, repoFacts, fs, applies) => {
    expect(await simplecovCoverageCommand.applies(repoFacts, fs)).toBe(applies);
  });

  it('runs RSpec and reads the formatter reports under coverage/', () => {
    expect(simplecovCoverageCommand.commands('/tmp/out', facts('rspec'))).toEqual([
      { command: 'bundle', args: ['exec', 'rspec'] },
    ]);
    expect(simplecovCoverageCommand.reports).toEqual([
      'coverage/coverage.xml',
      'coverage/lcov.info',
      'coverage/lcov/*.lcov',
    ]);
  });
});
