import type { HistoryEntry } from '@tolva/plugin';
import type { CheckReport } from '../signals/check.ts';

export type { HistoryEntry } from '@tolva/plugin';

export function parseHistory(text: string): HistoryEntry[] {
  return text.split('\n').flatMap((line) => {
    const entry = parseLine(line);
    return entry ? [entry] : [];
  });
}

export function serializeHistory(entries: HistoryEntry[]): string {
  return entries.map((entry) => `${JSON.stringify(entry)}\n`).join('');
}

export function seriesOf(entries: HistoryEntry[]): Map<string, number[]> {
  const ids = [...new Set(entries.flatMap((entry) => Object.keys(entry.values)))];
  return new Map(ids.map((id) => [id, entries.flatMap((entry) => entry.values[id] ?? [])]));
}

export function entryFromReport(
  report: CheckReport,
  commit: string,
  recordedAt: string,
): HistoryEntry {
  const packages = report.packages && {
    packages: Object.fromEntries(report.packages.map((pkg) => [pkg.name, valuesOf(pkg.aspects)])),
  };
  return { commit, recordedAt, values: valuesOf(report.aspects), ...packages };
}

function valuesOf(aspects: CheckReport['aspects']): Record<string, number> {
  const indicators = aspects.flatMap((aspect) => aspect.indicators);
  return Object.fromEntries(indicators.map((indicator) => [indicator.id, indicator.value]));
}

function parseLine(line: string): HistoryEntry | undefined {
  try {
    const entry: unknown = JSON.parse(line);
    return isEntry(entry) ? entry : undefined;
  } catch {
    return undefined;
  }
}

function isEntry(value: unknown): value is HistoryEntry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.commit === 'string' && typeof entry.values === 'object' && entry.values !== null
  );
}
