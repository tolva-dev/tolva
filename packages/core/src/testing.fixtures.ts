import { memoryFs, noFacts } from '@tolva/plugin/testing';
import type { Module } from './contracts/module.ts';
import type { Ecosystem, UpdateBot } from './contracts/plugin.ts';
import type { RepoFacts } from './facts/facts.ts';
import { runCheck } from './signals/check.ts';
import { withModuleRules } from './signals/module-rules.ts';
import type { Signal } from './signals/signal.ts';

/**
 * Test doubles for the built-in plugin packages, exported as `@tolva/core/testing`. The plugin-facing
 * ones live in `@tolva/plugin/testing`; `signalsOf` here runs a module through the real check.
 */
export {
  memoryFs,
  noFacts,
  reportsOf,
  toolsOf,
  zipOf,
  type FakeToolOutput,
  type ReportRecords,
} from '@tolva/plugin/testing';

/**
 * Signals of one module over in-memory files, with these ecosystems and update bots registered and
 * the ecosystems' rules for the module joined to it.
 */
export async function signalsOf(
  module: Module,
  files: Record<string, string>,
  facts: Partial<RepoFacts> = {},
  ecosystems: readonly Ecosystem[] = [],
  bots: readonly UpdateBot[] = [],
): Promise<Signal[]> {
  const report = await runCheck({
    modules: withModuleRules([module], ecosystems),
    fs: memoryFs(files),
    facts: { ...noFacts, ...facts },
    ecosystems,
    bots,
  });
  return report.aspects.flatMap((aspect) =>
    aspect.indicators.flatMap((indicator) => indicator.signals),
  ) as Signal[];
}
