import { runCheck, type Module, type RepoFacts, type Signal } from '@tolva/core';
import { memoryFs } from '../cli/io.fixtures.ts';
import { builtins } from './index.ts';

const noFacts: RepoFacts = { languages: [], packageManagers: [], testRunners: [], ci: [] };

/** Signals of one module over the built-in ecosystems and update bots. */
export async function builtinSignals(
  module: Module,
  files: Record<string, string>,
  facts: Partial<RepoFacts> = {},
): Promise<Signal[]> {
  const report = await runCheck({
    modules: [module],
    fs: memoryFs(files),
    facts: { ...noFacts, ...facts },
    ecosystems: builtins.ecosystems,
    bots: builtins.bots,
  });
  return report.aspects.flatMap((aspect) => aspect.indicators.flatMap((i) => i.signals));
}
