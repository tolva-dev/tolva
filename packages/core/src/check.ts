import type { Aspect } from './aspect.ts';
import type { RepoFacts } from './facts.ts';
import type { FileSystem } from './filesystem.ts';
import type { Weight } from './indicator.ts';
import type { Module, Rule } from './module.ts';
import { buildAspects, type AspectReport } from './report.ts';
import type { Signal } from './signal.ts';

export interface CheckOptions {
  modules: Module[];
  fs: FileSystem;
  facts: RepoFacts;
  config?: Readonly<Record<string, unknown>>;
  select?: readonly string[];
  history?: ReadonlyMap<string, readonly number[]>;
  weights?: Readonly<Partial<Record<Aspect, Weight>>>;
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

export interface Finding {
  rule: Rule;
  signals: Signal[];
}

export async function runCheck(options: CheckOptions): Promise<CheckReport> {
  const statuses = options.modules.map((module) => moduleStatus(module, options));
  const active = options.modules.filter((_, index) => statuses[index]?.status === 'ran');
  const outputs = await runProviders(active, options);
  const findings = active.flatMap((module) =>
    selectedRules(module, options.select).map((rule) => ({
      rule,
      signals: sortSignals(
        rule.detect({ outputs, facts: options.facts, config: options.config?.[module.id] }),
      ),
    })),
  );
  return { aspects: buildAspects(findings, options), modules: statuses };
}

function moduleStatus(module: Module, { config, facts, select }: CheckOptions): ModuleStatus {
  if (config?.[module.id] === false)
    return { id: module.id, status: 'skipped', reason: 'disabled' };
  if (!module.appliesTo(facts))
    return { id: module.id, status: 'skipped', reason: 'not applicable' };
  if (selectedRules(module, select).length === 0) {
    return { id: module.id, status: 'skipped', reason: 'not selected' };
  }
  return { id: module.id, status: 'ran' };
}

function selectedRules(module: Module, select: readonly string[] | undefined): Rule[] {
  if (!select || select.length === 0 || select.includes(module.id)) return module.rules;
  return module.rules.filter((rule) => select.includes(rule.id));
}

async function runProviders(modules: Module[], { fs, facts }: CheckOptions) {
  const providers = [
    ...new Map(modules.flatMap((m) => m.providers).map((p) => [p.id, p])).values(),
  ];
  const outputs = await Promise.all(providers.map((provider) => provider.run({ fs, facts })));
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
