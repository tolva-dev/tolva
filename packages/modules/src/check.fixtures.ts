import { runCheck, type Ecosystem, type Module, type RepoFacts, type Signal } from '@tolva/core';
import { memoryFs } from './fs.fixtures.ts';

export const noFacts: RepoFacts = { languages: [], packageManagers: [], testRunners: [], ci: [] };

export async function signalsOf(
  module: Module,
  files: Record<string, string>,
  facts: Partial<RepoFacts> = {},
  ecosystems: readonly Ecosystem[] = [],
) {
  const report = await runCheck({
    modules: [module],
    fs: memoryFs(files),
    facts: { ...noFacts, ...facts },
    ecosystems,
  });
  return report.aspects.flatMap((aspect) =>
    aspect.indicators.flatMap((indicator) => indicator.signals),
  ) as Signal[];
}
