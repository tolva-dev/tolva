import type { WorkspacePackage } from '../contracts/plugin.ts';
import type { DiffReport } from '../signals/diff.ts';
import type { PackageScope } from '../signals/packages.ts';
import { packageOwner } from './membership.ts';

/**
 * The packages a change reaches: those holding a changed file, then, transitively, the packages
 * that depend on one of them. Keyed by name.
 */
export function changeScope(
  packages: readonly WorkspacePackage[],
  changed: readonly string[],
): Map<string, PackageScope> {
  const owner = packageOwner(packages);
  const touchedPaths = new Set(changed.map(owner));
  const touched = packages.filter((p) => touchedPaths.has(p.path)).map((p) => p.name);
  const dependents = dependentsOf(packages, new Set(touched));
  return new Map([
    ...dependents.map((name) => [name, 'dependent'] as const),
    ...touched.map((name) => [name, 'touched'] as const),
  ]);
}

function dependentsOf(packages: readonly WorkspacePackage[], reached: Set<string>): string[] {
  const next = packages.filter(
    (p) => !reached.has(p.name) && p.dependsOn.some((name) => reached.has(name)),
  );
  if (next.length === 0) return [];
  const names = next.map((p) => p.name);
  return [...names, ...dependentsOf(packages, new Set([...reached, ...names]))];
}

/** The report with only the packages the change reaches, each marked touched or dependent. */
export function scopedToChange(report: DiffReport, changed: readonly string[]): DiffReport {
  if (!report.packages) return report;
  const scope = changeScope(report.packages, changed);
  const packages = report.packages.flatMap((pkg) => {
    const reached = scope.get(pkg.name);
    return reached ? [{ ...pkg, scope: reached }] : [];
  });
  return { ...report, packages };
}
