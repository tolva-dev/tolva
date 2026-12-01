import type { Ecosystem, Plugin } from '@tolva/plugin';
import { javascriptCommands } from './commands.ts';
import { jestCoverageCommand, vitestCoverageCommand } from './coverage.ts';
import { npmPackages, pnpmPackages, yarnPackages } from './lockfiles.ts';
import { vitestRecipe } from './recipe.ts';
import { pnpmLicenses } from './licenses.ts';
import { node } from './runtime.ts';
import { eslintInPackageJson } from './linters.ts';
import { npmUpdates } from './updates.ts';
import { manifestRules } from './manifest-rules.ts';
import { typesRules, typescriptEscapes } from './types.ts';
import { packageJsonHints } from './runtime-hints.ts';
import { npmReleases } from './releases.ts';

export const javascript: Ecosystem = {
  id: 'javascript',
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
    { path: 'pnpm-lock.yaml', packageManager: 'pnpm', parse: pnpmPackages },
    { path: 'package-lock.json', packageManager: 'npm', parse: npmPackages },
    { path: 'yarn.lock', packageManager: 'yarn', parse: yarnPackages },
  ],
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
  commands: javascriptCommands,
  coverage: [vitestCoverageCommand, jestCoverageCommand],
  typeEscapes: [typescriptEscapes],
  moduleRules: [manifestRules, typesRules],
  runtimeHints: [packageJsonHints],
};

export const plugin: Plugin = {
  name: '@tolva/plugin-ecosystems-javascript',
  ecosystems: [javascript],
  reports: [pnpmLicenses],
  releaseRegistries: [npmReleases],
};

export default plugin;
