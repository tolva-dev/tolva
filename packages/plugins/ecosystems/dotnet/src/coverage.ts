import type { CoverageCommand } from '@tolva/plugin';
import { projectsReference } from './recipe.ts';

/**
 * `dotnet test` with the coverlet data collector a test project references; it writes Cobertura
 * under a run directory of the results directory.
 */
export const coverletCoverageCommand: CoverageCommand = {
  id: 'dotnet-coverlet',
  applies: async (facts, fs) =>
    facts.languages.includes('csharp') && (await projectsReference(fs, 'coverlet.collector')),
  commands: (directory) => [
    {
      command: 'dotnet',
      args: ['test', '--collect:XPlat Code Coverage', '--results-directory', directory],
    },
  ],
};
