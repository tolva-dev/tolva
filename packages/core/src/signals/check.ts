import { noArtifacts, type ArtifactSource } from '../contracts/artifacts.ts';
import type { Aspect } from '../model/aspect.ts';
import type { RepoFacts } from '../facts/facts.ts';
import type { FileSystem } from '../contracts/filesystem.ts';
import type { HistoryEntry } from '../model/history.ts';
import type { Weight } from '../model/indicator.ts';
import type { MetricPoint, Module, ProviderContext, Rule, RuleInput } from '../contracts/module.ts';
import type { Ecosystem, UpdateBot } from '../contracts/plugin.ts';
import { noReports, noTools, type ReportSource, type ToolSource } from '../contracts/plugin.ts';
import { ruleRuns, runProviders, withFailures, type ModuleStatus } from './providers.ts';
import { readinessOf, selectedRules } from './readiness.ts';
import { buildAspects, type AspectReport } from './report.ts';
import { sortSignals, type Signal } from './signal.ts';
import { packageReports, type PackageReport } from './packages.ts';
import type { RepositoryPackage } from '../workspace/resolve.ts';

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
  /** Packages below the root, each reported on its own beside the repository. */
  packages?: readonly RepositoryPackage[];
  /** The history lines package series come from, where providers see no `records`. */
  packageRecords?: readonly HistoryEntry[];
}

export interface CheckReport {
  aspects: AspectReport[];
  modules: ModuleStatus[];
  /** Per package, in a repository with packages; absent otherwise. */
  packages?: PackageReport[];
}

export interface RuleFinding {
  rule: Rule;
  /** The rule's module, and what the rule ran on, for a package's share and its own options. */
  module: string;
  input: RuleInput;
  signals: Signal[];
  metric: number | undefined;
  parts?: Record<string, number> | undefined;
  series?: MetricPoint[] | undefined;
}

export async function runCheck(options: CheckOptions): Promise<CheckReport> {
  const context = providerContext(options);
  const ready = await Promise.all(options.modules.map((m) => readinessOf(m, options, context)));
  const ran = ready.filter((readiness) => readiness.status.status === 'ran');
  const run = await runProviders(
    ran.flatMap(({ module, providers }) =>
      providers.map((provider) => ({ provider, config: options.config?.[module.id] })),
    ),
    context,
  );
  const statuses = ready.map((readiness) => withFailures(readiness, run.failures));
  const active = ready.filter((_, index) => statuses[index]?.status === 'ran');
  const findings = active.flatMap(({ module }) =>
    selectedRules(module, options.select)
      .filter((rule) => ruleRuns(rule, run))
      .map((rule) => finding(rule, { outputs: run.outputs, options, module })),
  );
  const packages = options.packages?.length ? { packages: packageReports(findings, options) } : {};
  return { aspects: buildAspects(findings, options), modules: statuses, ...packages };
}

function finding(
  rule: Rule,
  {
    outputs,
    options,
    module,
  }: { outputs: ReadonlyMap<string, unknown>; options: CheckOptions; module: Module },
): RuleFinding {
  const ecosystems = options.ecosystems ?? [];
  const input = { outputs, facts: options.facts, ecosystems, config: options.config?.[module.id] };
  const detected = rule.detect(input);
  const signals = rule.metric ? detected : sortSignals(detected);
  const series = rule.metric?.series?.(input);
  const ran = { rule, module: module.id, input, signals };
  if (series) return { ...ran, metric: undefined, series };
  return { ...ran, metric: rule.metric?.value(input), parts: rule.metric?.parts?.(input) };
}

function providerContext(options: CheckOptions): ProviderContext {
  const { fs, facts, ecosystems = [], bots = [], records = [] } = options;
  const { artifacts = noArtifacts, reports = noReports, tools = noTools } = options;
  return { fs, facts, ecosystems, bots, artifacts, reports, tools, records, config: undefined };
}
