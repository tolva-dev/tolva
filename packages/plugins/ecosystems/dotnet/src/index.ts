import type { Ecosystem, Plugin } from '@tolva/plugin';
import { coverletCoverageCommand } from './coverage.ts';
import { dotnetRecipe } from './recipe.ts';
import { dotnet as dotnetRuntime } from './runtime.ts';

const projects = '**/*.{csproj,fsproj,sln}';

export const dotnet: Ecosystem = {
  id: 'dotnet',
  markers: [
    { glob: projects, fact: 'languages', value: 'csharp' },
    { glob: projects, fact: 'packageManagers', value: 'nuget' },
  ],
  runtimes: [dotnetRuntime],
  updateEcosystems: { nuget: 'nuget' },
  ciRecipes: [dotnetRecipe],
  coverage: [coverletCoverageCommand],
};

export const plugin: Plugin = { name: '@tolva/plugin-ecosystems-dotnet', ecosystems: [dotnet] };

export default plugin;
