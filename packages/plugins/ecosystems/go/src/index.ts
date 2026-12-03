import { cLikeComments, type Ecosystem, type Plugin } from '@tolva/plugin';
import { goCommands } from './commands.ts';
import { goCoverProfile } from './cover-profile.ts';
import { goCoverageCommand } from './coverage.ts';
import { goModuleLicenses } from './licenses.ts';
import { goRecipe } from './recipe.ts';
import { go as goRuntime } from './runtime.ts';
import { goModUpdates } from './updates.ts';
import { lintRules } from './golangci-lint/index.ts';
import { packageFiles } from './api-entries.ts';

export const go: Ecosystem = {
  id: 'go',
  apiEntries: packageFiles,
  commentMarkers: [{ ...cLikeComments, extensions: ['go'] }],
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
  moduleRules: [lintRules],
  coverage: [goCoverageCommand],
  /** Downloading modules runs none of their code. */
  runtimeHints: [
    {
      id: 'go-mod',
      hints: async (_, facts) =>
        facts.packageManagers.includes('gomod') ? { setup: 'go mod download' } : {},
    },
  ],
};

export const plugin: Plugin = {
  name: '@tolva/plugin-ecosystems-go',
  ecosystems: [go],
  reports: [goCoverProfile, goModuleLicenses],
};

export default plugin;
