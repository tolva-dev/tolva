import type { CheckReport } from './check.ts';

/** One part of an indicator, such as a function, base → head; `null` where it did not exist. */
export interface PartDelta {
  key: string;
  base: number | null;
  head: number | null;
  delta: number;
}

/** The most part deltas a diff keeps per indicator, largest first. */
export const partLimit = 20;

/** The parts that changed between the base and the head, largest change first. */
export function partDeltas(
  base: Readonly<Record<string, number>>,
  head: Readonly<Record<string, number>>,
): PartDelta[] {
  const keys = [...new Set([...Object.keys(base), ...Object.keys(head)])];
  return keys
    .map((key) => deltaOf(key, base[key] ?? null, head[key] ?? null))
    .filter((part) => part.delta !== 0)
    .toSorted((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || a.key.localeCompare(b.key))
    .slice(0, partLimit);
}

/** The report without the indicators' part breakdowns, as output and recorded. */
export function withoutParts<T extends CheckReport>(report: T): T {
  const packages = report.packages && {
    packages: report.packages.map((pkg) => ({ ...pkg, aspects: aspectsWithout(pkg.aspects) })),
  };
  return { ...report, aspects: aspectsWithout(report.aspects), ...packages };
}

function aspectsWithout<T extends { indicators: { parts?: unknown }[] }>(aspects: T[]): T[] {
  return aspects.map((aspect) => ({
    ...aspect,
    indicators: aspect.indicators.map(withoutBreakdown),
  }));
}

function withoutBreakdown<T extends { parts?: unknown }>(indicator: T): Omit<T, 'parts'> {
  const rest = { ...indicator };
  delete rest.parts;
  return rest;
}

function deltaOf(key: string, base: number | null, head: number | null): PartDelta {
  return { key, base, head, delta: (head ?? 0) - (base ?? 0) };
}
