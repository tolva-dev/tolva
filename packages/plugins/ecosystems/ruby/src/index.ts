import type { Ecosystem, Plugin } from '@tolva/plugin';
import { simplecovCoverageCommand } from './coverage.ts';
import { rspecRecipe } from './recipe.ts';
import { ruby as rubyRuntime } from './runtime.ts';
import { bundlerUpdates } from './updates.ts';

export const ruby: Ecosystem = {
  id: 'ruby',
  markers: [
    { file: 'Gemfile', fact: 'languages', value: 'ruby' },
    { file: 'Gemfile.lock', fact: 'packageManagers', value: 'bundler' },
    { file: '.rspec', fact: 'testRunners', value: 'rspec' },
  ],
  runtimes: [rubyRuntime],
  lockfiles: [{ path: 'Gemfile.lock', packageManager: 'bundler' }],
  linters: [{ language: 'ruby', configs: ['.rubocop.yml', '.standard.yml'] }],
  updateEcosystems: { bundler: 'bundler' },
  dependencyUpdates: [bundlerUpdates],
  ciRecipes: [rspecRecipe],
  coverage: [simplecovCoverageCommand],
};

export const plugin: Plugin = { name: '@tolva/plugin-ecosystems-ruby', ecosystems: [ruby] };

export default plugin;
