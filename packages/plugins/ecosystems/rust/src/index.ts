import type { Ecosystem, Plugin } from '@tolva/plugin';
import { cargoCommands } from './commands.ts';
import { llvmCovCoverageCommand } from './coverage.ts';
import { cargoMetadata } from './licenses.ts';
import { cargoPackages } from './lockfile.ts';
import { rustRecipe } from './recipe.ts';
import { cargoUpdates } from './updates.ts';
import { cratesReleases } from './releases.ts';

export const rust: Ecosystem = {
  id: 'rust',
  sourceExtensions: ['rs'],
  markers: [
    { file: 'Cargo.toml', fact: 'languages', value: 'rust' },
    { file: 'Cargo.lock', fact: 'packageManagers', value: 'cargo' },
  ],
  lockfiles: [{ path: 'Cargo.lock', packageManager: 'cargo', parse: cargoPackages }],
  updateEcosystems: { cargo: 'cargo' },
  ciRecipes: [rustRecipe],
  dependencyUpdates: [cargoUpdates],
  commands: [cargoCommands],
  coverage: [llvmCovCoverageCommand],
  /** Fetching crates runs none of their build scripts. */
  runtimeHints: [
    {
      id: 'cargo-fetch',
      hints: async (_, facts) =>
        facts.packageManagers.includes('cargo') ? { setup: 'cargo fetch --locked' } : {},
    },
  ],
};

export const plugin: Plugin = {
  name: '@tolva/plugin-ecosystems-rust',
  ecosystems: [rust],
  reports: [cargoMetadata],
  releaseRegistries: [cratesReleases],
};

export default plugin;
