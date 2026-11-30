import { filesMention, type CoverageCommand } from '@tolva/plugin';
import { coverageOf } from './recipe.ts';

/**
 * RSpec through Bundler, when SimpleCov has an lcov or Cobertura formatter; SimpleCov writes under
 * `coverage/` in the repository, so the reports are read from there. The gems must be installed.
 */
export const simplecovCoverageCommand: CoverageCommand = {
  id: 'ruby-simplecov',
  applies: async (facts, fs) =>
    facts.languages.includes('ruby') &&
    (facts.testRunners.includes('rspec') ||
      (await filesMention(fs, ['Gemfile', 'Gemfile.lock'], 'rspec'))) &&
    (await coverageOf(fs)) !== undefined,
  commands: () => [{ command: 'bundle', args: ['exec', 'rspec'] }],
  reports: ['coverage/coverage.xml', 'coverage/lcov.info', 'coverage/lcov/*.lcov'],
};
