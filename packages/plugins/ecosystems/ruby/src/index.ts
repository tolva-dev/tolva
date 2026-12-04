import { hashComments, type Ecosystem, type Plugin } from '@tolva/plugin';
import { simplecovCoverageCommand } from './coverage.ts';
import { gemMetadata } from './licenses.ts';
import { rspecRecipe } from './recipe.ts';
import { ruby as rubyRuntime } from './runtime.ts';
import { bundlerUpdates } from './updates.ts';
import { gemfileLock } from './lockfile.ts';

/**
 * No package manager commands: every Bundler command evaluates the Gemfile (and gemspecs), which
 * is Ruby the repository commits, so lockfile fixes stay report-only.
 */
export const ruby: Ecosystem = {
  id: 'ruby',
  commentMarkers: [{ ...hashComments, extensions: ['rb'], names: ['Rakefile', 'Gemfile'] }],
  sourceExtensions: ['rb'],
  markers: [
    { file: 'Gemfile', fact: 'languages', value: 'ruby' },
    { file: 'Gemfile.lock', fact: 'packageManagers', value: 'bundler' },
    { file: '.rspec', fact: 'testRunners', value: 'rspec' },
  ],
  runtimes: [rubyRuntime],
  lockfiles: [gemfileLock],
  linters: [{ language: 'ruby', configs: ['.rubocop.yml', '.standard.yml'] }],
  updateEcosystems: { bundler: 'bundler' },
  dependencyUpdates: [bundlerUpdates],
  ciRecipes: [rspecRecipe],
  coverage: [simplecovCoverageCommand],
};

export const plugin: Plugin = {
  name: '@tolva/plugin-ecosystems-ruby',
  ecosystems: [ruby],
  reports: [gemMetadata],
};

export default plugin;
