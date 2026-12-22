import { runCheck, type Module, type RepoFacts, type Signal } from '@tolva/core';
import { memoryFs } from '@tolva/plugin/testing';

export { memoryFs };

export const noFacts: RepoFacts = { languages: [], packageManagers: [], testRunners: [], ci: [] };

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
