import { cLikeComments, type Ecosystem, type Plugin } from '@tolva/plugin';
import { coverletCoverageCommand } from './coverage.ts';
import { csharpLinter } from './linters.ts';
import { dotnetRecipe } from './recipe.ts';
import { dotnet as dotnetRuntime } from './runtime.ts';
import { typesRules } from './strictness.ts';
import { nugetUpdates } from './updates.ts';
import { packagesLock } from './lockfile.ts';

const projects = '**/*.{csproj,fsproj,sln}';

/**
 * No package manager commands: `dotnet add package --no-restore` edits a project but leaves
 * packages.lock.json stale, and the restore that rewrites it runs the repository's MSBuild targets.
 */
export const dotnet: Ecosystem = {
  id: 'dotnet',
  commentMarkers: [{ ...cLikeComments, extensions: ['cs'] }],
  markers: [
    { glob: projects, fact: 'languages', value: 'csharp' },
    { glob: projects, fact: 'packageManagers', value: 'nuget' },
  ],
  runtimes: [dotnetRuntime],
  lockfiles: [packagesLock],
  linters: [csharpLinter],
  updateEcosystems: { nuget: 'nuget' },
  ciRecipes: [dotnetRecipe],
  dependencyUpdates: [nugetUpdates],
  coverage: [coverletCoverageCommand],
  moduleRules: [typesRules],
};

export const plugin: Plugin = { name: '@tolva/plugin-ecosystems-dotnet', ecosystems: [dotnet] };

export default plugin;
