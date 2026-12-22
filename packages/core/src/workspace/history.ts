import type { HistoryEntry } from '../model/history.ts';
import { seriesOf } from '../model/history.ts';

/** One package's indicator series from the history lines that recorded it. */
export function packageSeries(
  entries: readonly HistoryEntry[],
  name: string,
): Map<string, number[]> {
  return seriesOf(entries.map((entry) => ({ ...entry, values: entry.packages?.[name] ?? {} })));
}
