import { noArtifacts, type ArtifactSource } from '../contracts/artifacts.ts';
import type { Aspect } from '../model/aspect.ts';
import type { RepoFacts } from '../facts/facts.ts';
import type { FileSystem } from '../contracts/filesystem.ts';
import type { HistoryEntry } from '../model/history.ts';
import type { Weight } from '../model/indicator.ts';
import type { Module, ProviderContext, Rule } from '../contracts/module.ts';
import type { Ecosystem, UpdateBot } from '../contracts/plugin.ts';
import { noReports, noTools, type ReportSource, type ToolSource } from '../contracts/plugin.ts';
import { failedProvider, runProviders, withFailures, type ModuleStatus } from './providers.ts';
import { buildAspects, type AspectReport } from './report.ts';
import { missingRequirement } from './requirements.ts';
import type { Signal } from './signal.ts';

export type { ModuleStatus } from './providers.ts';

export interface CheckOptions {
  modules: Module[];
  fs: FileSystem;
  facts: RepoFacts;
  /** The registered ecosystems, whose parts modules read; none when omitted. */
  ecosystems?: readonly Ecosystem[];
  /** The registered update bots, whose configurations modules read; none when omitted. */
  bots?: readonly UpdateBot[];
  config?: Readonly<Record<string, unknown>>;
  select?: readonly string[];
  history?: ReadonlyMap<string, readonly number[]>;
  records?: readonly HistoryEntry[];
  weights?: Readonly<Partial<Record<Aspect, Weight>>>;
  artifacts?: ArtifactSource;
  reports?: ReportSource;
  /** Runs the tools of `requires.tools`; modules that need one are skipped without it. */
  tools?: ToolSource;
}

export interface CheckReport {
  aspects: AspectReport[];
  modules: ModuleStatus[];
}

export interface RuleFinding {
  rule: Rule;
  signals: Signal[];
  metric: number | undefined;
}

export async function runCheck(options: CheckOptions): Promise<CheckReport> {
  const context = providerContext(options);
  const ready = await Promise.all(options.modules.map((m) => moduleStatus(m, options, context)));
  const ran = options.modules.filter((_, index) => ready[index]?.status === 'ran');
  const { outputs, failures } = await runProviders(ran, context);
  const statuses = ready.map((status) => withFailures(status, ran, failures));
  const active = ran.filter((module) => !failedProvider(module, failures));
  const findings = active.flatMap((module) =>
    selectedRules(module, options.select).map((rule) => {
      const ecosystems = options.ecosystems ?? [];
      const input = {
        outputs,
        facts: options.facts,
        ecosystems,
        config: options.config?.[module.id],
      };
      const detected = rule.detect(input);
      const signals = rule.metric ? detected : sortSignals(detected);
      return { rule, signals, metric: rule.metric?.value(input) };
    }),
  );
  return { aspects: buildAspects(findings, options), modules: statuses };
}

function providerContext(options: CheckOptions): ProviderContext {
  const { fs, facts, ecosystems = [], bots = [], records = [] } = options;
  const { artifacts = noArtifacts, reports = noReports, tools = noTools } = options;
  return { fs, facts, ecosystems, bots, artifacts, reports, tools, records };
}

async function moduleStatus(
  module: Module,
  { config, facts, ecosystems = [], select }: CheckOptions,
  { artifacts, tools }: ProviderContext,
): Promise<ModuleStatus> {
  if (config?.[module.id] === false)
    return { id: module.id, status: 'skipped', reason: 'disabled' };
  if (!module.appliesTo(facts, ecosystems))
    return { id: module.id, status: 'skipped', reason: 'not applicable' };
  if (selectedRules(module, select).length === 0) {
    return { id: module.id, status: 'skipped', reason: 'not selected' };
  }
  const missing = await missingRequirement(module, artifacts, tools, config?.[module.id]);
  if (missing) return { id: module.id, status: 'skipped', reason: missing };
  return { id: module.id, status: 'ran' };
}

function selectedRules(module: Module, select: readonly string[] | undefined): Rule[] {
  if (!select || select.length === 0 || select.includes(module.id)) return module.rules;
  return module.rules.filter((rule) => select.includes(rule.id));
}

function sortSignals(signals: Signal[]): Signal[] {
  const key = (signal: Signal) =>
    [
      signal.location?.path ?? '',
      String(signal.location?.startLine ?? 0).padStart(8, '0'),
      signal.fingerprint,
    ].join('\u0000');
  return signals.toSorted((a, b) => key(a).localeCompare(key(b)));
}
