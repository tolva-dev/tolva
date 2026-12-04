import type { Ecosystem, Plugin } from '@tolva/plugin';
import { composerCommands } from './commands.ts';
import { phpunitCoverageCommand } from './coverage.ts';
import { phpunitRecipe } from './recipe.ts';
import { php as phpRuntime } from './runtime.ts';
import { composerUpdates } from './updates.ts';
import { composerLock } from './lockfile.ts';

export const php: Ecosystem = {
  id: 'php',
  commentMarkers: [{ inline: ['//', '/*', '#'], leading: ['*'], extensions: ['php'] }],
  markers: [
    { file: 'composer.json', fact: 'languages', value: 'php' },
    { file: 'composer.json', fact: 'packageManagers', value: 'composer' },
  ],
  runtimes: [phpRuntime],
  lockfiles: [composerLock],
  updateEcosystems: { composer: 'composer' },
  ciRecipes: [phpunitRecipe],
  dependencyUpdates: [composerUpdates],
  commands: [composerCommands],
  coverage: [phpunitCoverageCommand],
};

export const plugin: Plugin = { name: '@tolva/plugin-ecosystems-php', ecosystems: [php] };

export default plugin;
