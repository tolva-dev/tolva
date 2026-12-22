import { memoryFs, noFacts } from '@tolva/plugin/testing';
import { outputIfRan, type Module, type Provider, type Rule } from './contracts/module.ts';
import { signalOf } from './contracts/plugin.ts';
import type { Ecosystem, ToolRequirement, UpdateBot } from './contracts/plugin.ts';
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

/** A tool that prints lines, for testing modules that need tools. */
export const toy: ToolRequirement = {
  name: 'toy',
  version: '1.2.3',
  launcher: 'binary',
  run: ['{root}'],
};

/** The non-empty lines `toy` printed. */
export const toyLines: Provider<string[]> = {
  id: 'toy',
  run: async ({ tools }) => (await tools.run(toy)).stdout.split('\n').filter(Boolean),
};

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

/**
 * A module with this id whose one rule, `rule`, reports each entry of what the ecosystem's providers
 * fed to it return, joined with the ecosystem's module rules: for testing an ecosystem's feeding part.
 */
export function fedModule(id: string, rule: string, ecosystem: Ecosystem): Module {
  const providers = (ecosystem.moduleRules ?? [])
    .filter((addition) => addition.module === id && addition.feeds?.includes(rule))
    .flatMap((addition) => addition.providers ?? []);
  const listing: Rule = {
    ...{ id: rule, summary: rule, aspect: 'maintainability', severity: 'low', uses: [] },
    detect: (input) =>
      providers.flatMap((provider) =>
        ((outputIfRan(input, provider) as Record<string, unknown>[] | undefined) ?? []).map(
          (entry, index) =>
            signalOf(listing, id, {
              target: { kind: 'entry', id: `${provider.id}#${index}` },
              location: null,
              message: provider.id,
              value: entry,
              key: [provider.id, String(index)],
              fixable: 'none',
            }),
        ),
      ),
  };
  const module = { id, summary: id, appliesTo: () => true, providers: [], rules: [listing] };
  return withModuleRules([module], [ecosystem])[0] as Module;
}

/**
 * A module with this id and nothing of its own, joined with the ecosystems' module rules: for
 * testing the rules an ecosystem adds to a module it does not own.
 */
export function joinedModule(id: string, ecosystems: readonly Ecosystem[]): Module {
  const module = { id, summary: id, appliesTo: () => true, providers: [], rules: [] };
  return withModuleRules([module], ecosystems)[0] as Module;
}
