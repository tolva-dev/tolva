import { noArtifacts, type ArtifactSource } from '../contracts/artifacts.ts';
import type { Aspect } from '../model/aspect.ts';
import type { RepoFacts } from '../facts/facts.ts';
import type { FileSystem } from '../contracts/filesystem.ts';
import type { HistoryEntry } from '../model/history.ts';
import type { Weight } from '../model/indicator.ts';
import type { Module, Rule } from '../contracts/module.ts';
import type { Ecosystem, UpdateBot } from '../contracts/plugin.ts';
import { noReports, type ReportSource } from '../contracts/plugin.ts';
import { buildAspects, type AspectReport } from './report.ts';
import type { Signal } from './signal.ts';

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
}

export interface ModuleStatus {
  id: string;
  status: 'ran' | 'skipped';
  reason?: string;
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
  const artifacts = options.artifacts ?? noArtifacts;
  const statuses = await Promise.all(
    options.modules.map((m) => moduleStatus(m, options, artifacts)),
  );
  const active = options.modules.filter((_, index) => statuses[index]?.status === 'ran');
  const outputs = await runProviders(active, options, artifacts);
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

async function moduleStatus(
  module: Module,
  { config, facts, ecosystems = [], select }: CheckOptions,
  artifacts: ArtifactSource,
): Promise<ModuleStatus> {
  if (config?.[module.id] === false)
    return { id: module.id, status: 'skipped', reason: 'disabled' };
  if (!module.appliesTo(facts, ecosystems))
    return { id: module.id, status: 'skipped', reason: 'not applicable' };
  if (selectedRules(module, select).length === 0) {
    return { id: module.id, status: 'skipped', reason: 'not selected' };
  }
  const missing = await missingArtifacts(module, artifacts);
  if (missing.length > 0) {
    return { id: module.id, status: 'skipped', reason: `missing artifact ${missing.join(', ')}` };
  }
  return { id: module.id, status: 'ran' };
}

function selectedRules(module: Module, select: readonly string[] | undefined): Rule[] {
  if (!select || select.length === 0 || select.includes(module.id)) return module.rules;
  return module.rules.filter((rule) => select.includes(rule.id));
}

async function missingArtifacts(module: Module, artifacts: ArtifactSource): Promise<string[]> {
  const names = module.requires?.artifacts ?? [];
  const present = await Promise.all(
    names.map(async (name) => (await artifacts.get(name)) !== undefined),
  );
  return names.filter((_, index) => !present[index]);
}

async function runProviders(
  modules: Module[],
  { fs, facts, ecosystems = [], bots = [], records = [], reports = noReports }: CheckOptions,
  artifacts: ArtifactSource,
) {
  const providers = [
    ...new Map(modules.flatMap((m) => m.providers).map((p) => [p.id, p])).values(),
  ];
  const outputs = await Promise.all(
    providers.map((provider) =>
      provider.run({ fs, facts, ecosystems, bots, artifacts, reports, records }),
    ),
  );
  return new Map(providers.map((provider, index) => [provider.id, outputs[index]]));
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
