import { cLikeComments, type Ecosystem, type Plugin } from '@tolva/plugin';
import { javascriptCommands } from './commands.ts';
import { jestCoverageCommand, vitestCoverageCommand } from './coverage.ts';
import { npmPackages, pnpmPackages, yarnPackages } from './lockfiles.ts';
import { vitestRecipe } from './recipe.ts';
import { pnpmLicenses } from './licenses.ts';
import { node } from './runtime.ts';
import { eslintInPackageJson } from './linters.ts';
import { npmUpdates } from './updates.ts';
import { manifestRules } from './manifest-rules.ts';
import { withoutDependency } from './manifest-edit.ts';
import { unusedRules } from './knip/index.ts';
import { typesRules, typescriptEscapes } from './types.ts';
import { packageJsonHints } from './runtime-hints.ts';
import { npmReleases } from './releases.ts';
import { javascriptRelease } from './release.ts';
import { npmDeclared, pnpmDeclared } from './declared.ts';
import { npmReleaseHistory } from './release-history.ts';
import { yarnDeclared } from './yarn-declared.ts';
import { packageEntries } from './api-entries.ts';
import { javascriptWorkspace } from './workspace.ts';

export const javascript: Ecosystem = {
  id: 'javascript',
  apiEntries: packageEntries,
  workspacePackages: javascriptWorkspace,
  commentMarkers: [
    { ...cLikeComments, extensions: ['ts', 'tsx', 'mts', 'cts', 'js', 'jsx', 'mjs', 'cjs'] },
    { inline: ['<!--', '//', '/*'], leading: ['*'], extensions: ['vue', 'svelte'] },
  ],
  sourceExtensions: ['ts', 'tsx', 'mts', 'cts', 'js', 'jsx', 'mjs', 'cjs'],
  generatedSuffixes: ['.d.ts'],
  markers: [
    { file: 'package.json', fact: 'languages', value: 'javascript' },
    { file: 'tsconfig.json', fact: 'languages', value: 'typescript' },
    { glob: '**/tsconfig*.json', fact: 'languages', value: 'typescript' },
    { file: 'pnpm-lock.yaml', fact: 'packageManagers', value: 'pnpm' },
    { file: 'package-lock.json', fact: 'packageManagers', value: 'npm' },
    { file: 'yarn.lock', fact: 'packageManagers', value: 'yarn' },
    { file: 'vitest.config.ts', fact: 'testRunners', value: 'vitest' },
  ],
  runtimes: [node],
  lockfiles: [
    { path: 'pnpm-lock.yaml', packageManager: 'pnpm', parse: pnpmPackages, declared: pnpmDeclared },
    { path: 'package-lock.json', packageManager: 'npm', parse: npmPackages, declared: npmDeclared },
    { path: 'yarn.lock', packageManager: 'yarn', parse: yarnPackages, declared: yarnDeclared },
  ],
  releaseHistories: [npmReleaseHistory],
  linters: [
    {
      language: 'javascript',
      covers: ['typescript'],
      configs: [
        'eslint.config.*',
        '.eslintrc*',
        'biome.json',
        'biome.jsonc',
        '.oxlintrc.json',
        'deno.json',
      ],
      inline: eslintInPackageJson,
    },
  ],
  updateEcosystems: { pnpm: 'npm', npm: 'npm', yarn: 'npm' },
  ciRecipes: [vitestRecipe],
  dependencyUpdates: [npmUpdates],
  manifestEdits: [{ file: 'package.json', without: withoutDependency }],
  commands: javascriptCommands,
  coverage: [vitestCoverageCommand, jestCoverageCommand],
  typeEscapes: [typescriptEscapes],
  moduleRules: [manifestRules, typesRules, unusedRules],
  runtimeHints: [packageJsonHints],
  release: javascriptRelease,
};

export const plugin: Plugin = {
  name: '@tolva/plugin-ecosystems-javascript',
  ecosystems: [javascript],
  reports: [pnpmLicenses],
  releaseRegistries: [npmReleases],
};

export default plugin;
