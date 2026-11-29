import type { CheckReport } from './check.ts';

export interface HistoryEntry {
  commit: string;
  recordedAt: string;
  values: Record<string, number>;
  /** Tests that failed in the run behind this commit (`classname > name`), when a JUnit report was there. */
  failedTests?: string[];
}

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
