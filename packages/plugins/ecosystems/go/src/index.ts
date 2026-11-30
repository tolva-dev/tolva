import type { Ecosystem, Plugin } from '@tolva/plugin';
import { goCommands } from './commands.ts';
import { goRecipe } from './recipe.ts';
import { go as goRuntime } from './runtime.ts';
import { goModUpdates } from './updates.ts';

export const go: Ecosystem = {
  id: 'go',
  sourceExtensions: ['go'],
  markers: [
    { file: 'go.mod', fact: 'languages', value: 'go' },
    { file: 'go.mod', fact: 'packageManagers', value: 'gomod' },
  ],
  runtimes: [goRuntime],
  lockfiles: [{ path: 'go.sum', packageManager: 'gomod' }],
  linters: [{ language: 'go', configs: ['.golangci.*'] }],
  updateEcosystems: { gomod: 'gomod' },
  ciRecipes: [goRecipe],
  dependencyUpdates: [goModUpdates],
  commands: [goCommands],
};

export const plugin: Plugin = { name: '@tolva/plugin-ecosystems-go', ecosystems: [go] };

export default plugin;
