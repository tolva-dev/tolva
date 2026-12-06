import { cLikeComments, type Ecosystem, type Plugin } from '@tolva/plugin';
import { cargoCommands } from './commands.ts';
import { llvmCovCoverageCommand } from './coverage.ts';
import { cargoMetadata } from './licenses.ts';
import { cargoPackages } from './lockfile.ts';
import { cargoDeclared } from './declared.ts';
import { cratesReleaseHistory } from './release-history.ts';
import { rustRecipe } from './recipe.ts';
import { cargoUpdates } from './updates.ts';
import { withoutCrate } from './cargo-manifest.ts';
import { unusedRules } from './unused.ts';
import { cratesReleases } from './releases.ts';
import { rustRelease } from './release.ts';
import { crateEntries } from './api-entries.ts';
import { cargoWorkspace } from './workspace.ts';

export const rust: Ecosystem = {
  id: 'rust',
  apiEntries: crateEntries,
  workspacePackages: cargoWorkspace,
  commentMarkers: [{ ...cLikeComments, extensions: ['rs'] }],
  sourceExtensions: ['rs'],
  markers: [
    { file: 'Cargo.toml', fact: 'languages', value: 'rust' },
    { file: 'Cargo.lock', fact: 'packageManagers', value: 'cargo' },
  ],
  lockfiles: [
    { path: 'Cargo.lock', packageManager: 'cargo', parse: cargoPackages, declared: cargoDeclared },
  ],
  releaseHistories: [cratesReleaseHistory],
  updateEcosystems: { cargo: 'cargo' },
  ciRecipes: [rustRecipe],
  dependencyUpdates: [cargoUpdates],
  manifestEdits: [{ file: 'Cargo.toml', without: (text, _, name) => withoutCrate(text, name) }],
  commands: [cargoCommands],
  moduleRules: [unusedRules],
  coverage: [llvmCovCoverageCommand],
  release: rustRelease,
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
