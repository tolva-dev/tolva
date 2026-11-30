import type { Module, ProviderContext, RepoFacts, Rule, Signal } from '../contract.ts';
import { noReports } from '../report-source.ts';
import { noTools } from '../tools.ts';
import { memoryFs } from './fs.ts';

export const noFacts: RepoFacts = { languages: [], packageManagers: [], testRunners: [], ci: [] };

/** What else a module sees besides its files; `config` is its section of `modules:`. */
export type SignalsContext = Partial<Omit<ProviderContext, 'fs' | 'facts'>> & {
  facts?: Partial<RepoFacts>;
  config?: unknown;
};

/**
 * The signals of one module over in-memory files, as tolva reports them once the module runs: its
 * applicable providers, then every rule whose outputs are present, sorted by location unless it has
 * a metric. `appliesTo` and `requires` are not checked; test them on their own.
 */
export async function signalsOf(
  module: Module,
  files: Record<string, string>,
  context: SignalsContext = {},
): Promise<Signal[]> {
  const provider = providerContext(files, context);
  const applicable = module.providers.filter(
    (each) => each.appliesTo?.(provider.facts, provider.ecosystems) ?? true,
  );
  const ran = await Promise.all(
    applicable.map(async (each) => [each.id, await each.run(provider)]),
  );
  const input = {
    outputs: new Map(ran as [string, unknown][]),
    ...provider,
    config: context.config,
  };
  return module.rules
    .filter((rule) => rule.uses.length === 0 || rule.uses.some((id) => input.outputs.has(id)))
    .flatMap((rule) => sorted(rule, rule.detect(input)));
}

function providerContext(files: Record<string, string>, context: SignalsContext): ProviderContext {
  const {
    ecosystems = [],
    bots = [],
    records = [],
    reports = noReports,
    tools = noTools,
  } = context;
  const artifacts = context.artifacts ?? { get: async () => undefined };
  const facts = { ...noFacts, ...context.facts };
  const config = context.config;
  return {
    fs: memoryFs(files),
    facts,
    ecosystems,
    bots,
    artifacts,
    reports,
    tools,
    records,
    config,
  };
}

function sorted(rule: Rule, signals: Signal[]): Signal[] {
  if (rule.metric) return signals;
  const key = ({ location, fingerprint }: Signal) =>
    [location?.path ?? '', String(location?.startLine ?? 0).padStart(8, '0'), fingerprint].join(
      '\u0000',
    );
  return signals.toSorted((a, b) => key(a).localeCompare(key(b)));
}
