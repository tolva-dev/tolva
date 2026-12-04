import { hashComments, type Ecosystem, type Plugin } from '@tolva/plugin';
import { mixPackages } from './lockfile.ts';
import { mixRecipe } from './recipe.ts';
import { elixirRuntime, erlangRuntime } from './runtime.ts';
import { mixUpdates } from './updates.ts';

/** Elixir with Mix and Hex, on Erlang/OTP. */
export const elixir: Ecosystem = {
  id: 'elixir',
  commentMarkers: [{ ...hashComments, extensions: ['ex', 'exs'] }],
  sourceExtensions: ['ex', 'exs'],
  markers: [
    { file: 'mix.exs', fact: 'languages', value: 'elixir' },
    { file: 'mix.exs', fact: 'packageManagers', value: 'mix' },
  ],
  runtimes: [elixirRuntime, erlangRuntime],
  lockfiles: [{ path: 'mix.lock', packageManager: 'mix', parse: mixPackages }],
  linters: [{ language: 'elixir', configs: ['.credo.exs'] }],
  updateEcosystems: { mix: 'mix' },
  ciRecipes: [mixRecipe],
  testFiles: [/_test\.exs$/],
  dependencyUpdates: [mixUpdates],
};

export const plugin: Plugin = { name: '@tolva/plugin-ecosystems-elixir', ecosystems: [elixir] };

export default plugin;
