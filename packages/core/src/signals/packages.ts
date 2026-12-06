import { packageSeries } from '../workspace/history.ts';
import { packageOwner } from '../workspace/membership.ts';
import type { RepositoryPackage } from '../workspace/resolve.ts';
import type { CheckOptions, RuleFinding } from './check.ts';
import { buildAspects, type AspectReport } from './report.ts';
import { signalPath, sortSignals } from './signal.ts';

export interface PackageReport {
  name: string;
  path: string;
  dependsOn: string[];
  aspects: AspectReport[];
}

/** How a change reaches a package: it changes a file of it, or of a package it depends on. */
export type PackageScope = 'touched' | 'dependent';

type Inside = (path: string) => boolean;

/** Each package's aspects from the repository's findings, against its own history and weights. */
export function packageReports(findings: RuleFinding[], options: CheckOptions): PackageReport[] {
  const packages = options.packages ?? [];
  const owner = packageOwner(packages);
  return packages.map((pkg) => {
    const inside = (path: string) => owner(path) === pkg.path;
    const scoped = findings.flatMap((finding) => packageFinding(overridden(finding, pkg), inside));
    const weights = { ...options.weights, ...pkg.overrides?.weights };
    const history = packageSeries(options.packageRecords ?? options.records ?? [], pkg.name);
    const aspects = buildAspects(scoped, { ...options, weights, history });
    return { name: pkg.name, path: pkg.path, dependsOn: pkg.dependsOn, aspects };
  });
}

/** The finding detected again under the package's options for its module, when it has any. */
function overridden(finding: RuleFinding, pkg: RepositoryPackage): RuleFinding {
  const override = pkg.overrides?.modules?.[finding.module];
  if (override === undefined) return finding;
  const input = { ...finding.input, config: merged(finding.input.config, override) };
  const detected = finding.rule.detect(input);
  return { ...finding, input, signals: finding.rule.metric ? detected : sortSignals(detected) };
}

/** The package's share: its signals, and a metric's value over its files where the metric can say. */
function packageFinding(finding: RuleFinding, inside: Inside): RuleFinding[] {
  const signals = finding.signals.filter((signal) => isInside(signalPath(signal), inside));
  const metric = finding.rule.metric;
  if (!metric) return [{ ...finding, signals, metric: undefined }];
  if (finding.series || !metric.within) return [];
  const value = metric.within(finding.input, inside);
  if (value === undefined) return [];
  const parts = finding.parts && partsInside(finding.parts, inside);
  return [{ ...finding, signals, metric: value, parts }];
}

function partsInside(parts: Record<string, number>, inside: Inside): Record<string, number> {
  return Object.fromEntries(
    Object.entries(parts).filter(([key]) => inside(key.split('#')[0] ?? key)),
  );
}

function isInside(path: string | undefined, inside: Inside): boolean {
  return path !== undefined && inside(path);
}

function merged(base: unknown, override: unknown): unknown {
  return isRecord(base) && isRecord(override) ? { ...base, ...override } : override;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
