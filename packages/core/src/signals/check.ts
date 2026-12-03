import { noArtifacts, type ArtifactSource } from '../contracts/artifacts.ts';
import type { Aspect } from '../model/aspect.ts';
import type { RepoFacts } from '../facts/facts.ts';
import type { FileSystem } from '../contracts/filesystem.ts';
import type { HistoryEntry } from '../model/history.ts';
import type { Weight } from '../model/indicator.ts';
import type { MetricPoint, Module, ProviderContext, Rule } from '../contracts/module.ts';
import type { Ecosystem, UpdateBot } from '../contracts/plugin.ts';
import { noReports, noTools, type ReportSource, type ToolSource } from '../contracts/plugin.ts';
import { ruleRuns, runProviders, withFailures, type ModuleStatus } from './providers.ts';
import { readinessOf, selectedRules } from './readiness.ts';
import { buildAspects, type AspectReport } from './report.ts';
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
  return { aspects: buildAspects(findings, options), modules: statuses };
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
  if (series) return { rule, signals, metric: undefined, series };
  return { rule, signals, metric: rule.metric?.value(input), parts: rule.metric?.parts?.(input) };
}

function providerContext(options: CheckOptions): ProviderContext {
  const { fs, facts, ecosystems = [], bots = [], records = [] } = options;
  const { artifacts = noArtifacts, reports = noReports, tools = noTools } = options;
  return { fs, facts, ecosystems, bots, artifacts, reports, tools, records, config: undefined };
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
