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
  const indicators = report.aspects.flatMap((aspect) => aspect.indicators);
  return { commit, recordedAt, values: Object.fromEntries(indicators.map((i) => [i.id, i.value])) };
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
