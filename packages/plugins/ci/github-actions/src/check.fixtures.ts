import { matchesGlob } from 'node:path';
import { runCheck, type FileSystem, type Module, type RepoFacts, type Signal } from '@tolva/core';

export const noFacts: RepoFacts = { languages: [], packageManagers: [], testRunners: [], ci: [] };

export function memoryFs(files: Record<string, string>): FileSystem {
  return {
    read: async (path) => files[path],
    glob: async (pattern) =>
      Object.keys(files)
        .filter((path) => matchesGlob(path, pattern))
        .sort(),
  };
}

export async function signalsOf(
  module: Module,
  files: Record<string, string>,
  facts: Partial<RepoFacts> = {},
) {
  const report = await runCheck({
    modules: [module],
    fs: memoryFs(files),
    facts: { ...noFacts, ...facts },
  });
  return report.aspects.flatMap((aspect) =>
    aspect.indicators.flatMap((indicator) => indicator.signals),
  ) as Signal[];
}
