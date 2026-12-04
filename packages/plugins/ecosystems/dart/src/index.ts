import { cLikeComments, type Ecosystem, type Plugin } from '@tolva/plugin';
import { pubspecLock } from './lockfile.ts';
import { typesRules } from './strictness.ts';
import { dartRecipe, flutterRecipe } from './recipe.ts';
import { pubUpdates } from './updates.ts';

/**
 * Dart and Flutter with pub. No runtime: Dart and Flutter publish no end-of-life dates for their
 * release lines.
 */
export const dart: Ecosystem = {
  id: 'dart',
  commentMarkers: [{ ...cLikeComments, extensions: ['dart'] }],
  sourceExtensions: ['dart'],
  markers: [
    { file: 'pubspec.yaml', fact: 'languages', value: 'dart' },
    { file: 'pubspec.yaml', fact: 'packageManagers', value: 'pub' },
  ],
  lockfiles: [pubspecLock],
  linters: [{ language: 'dart', configs: ['analysis_options.yaml'] }],
  updateEcosystems: { pub: 'pub' },
  moduleRules: [typesRules],
  ciRecipes: [flutterRecipe, dartRecipe],
  testFiles: [/_test\.dart$/, /(^|\/)integration_test\//],
  dependencyUpdates: [pubUpdates],
};

export const plugin: Plugin = { name: '@tolva/plugin-ecosystems-dart', ecosystems: [dart] };

export default plugin;
