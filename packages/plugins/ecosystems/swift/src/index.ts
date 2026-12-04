import { cLikeComments, type Ecosystem, type Plugin } from '@tolva/plugin';
import { typesRules } from './strictness.ts';
import { resolvedPackages } from './lockfile.ts';
import { swiftRecipe } from './recipe.ts';
import { swift as swiftRuntime } from './runtime.ts';
import { swiftUpdates } from './updates.ts';

/** Swift packages built with the Swift Package Manager. */
export const swift: Ecosystem = {
  id: 'swift',
  commentMarkers: [{ ...cLikeComments, extensions: ['swift'] }],
  sourceExtensions: ['swift'],
  markers: [
    { file: 'Package.swift', fact: 'languages', value: 'swift' },
    { file: 'Package.swift', fact: 'packageManagers', value: 'swiftpm' },
  ],
  runtimes: [swiftRuntime],
  lockfiles: [{ path: 'Package.resolved', packageManager: 'swiftpm', parse: resolvedPackages }],
  linters: [{ language: 'swift', configs: ['.swiftlint.yml', '.swiftlint.yaml', '.swift-format'] }],
  updateEcosystems: { swiftpm: 'swift' },
  moduleRules: [typesRules],
  ciRecipes: [swiftRecipe],
  testFiles: [/(^|\/)Tests\//, /Tests?\.swift$/],
  dependencyUpdates: [swiftUpdates],
};

export const plugin: Plugin = { name: '@tolva/plugin-ecosystems-swift', ecosystems: [swift] };

export default plugin;
