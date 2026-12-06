import type { Html } from './html.ts';

type Cell = Html | string | number;

/** A count, amount, share, size, or duration: `12`, `$3.40`, `-0.33`, `27%`, `1.2M`, `850 ms`. */
const numberText = /^[-+]?\$?\d[\d,]*(\.\d+)?\s?(%|[kMB]|[KMGT]B|ms|s|m|h|d|pts)?$/;

/** Placeholders that stand in for a number without breaking the column's alignment. */
const placeholders = new Set(['-', '–', '']);

/** Which columns hold only numbers (placeholders aside), to align right in tabular figures. */
export function numericColumns(rows: readonly (readonly Cell[])[]): boolean[] {
  const width = Math.max(0, ...rows.map((row) => row.length));
  return Array.from({ length: width }, (_, column) => {
    const texts = rows.map((row) => textOf(row[column] ?? ''));
    const filled = texts.filter((text) => !placeholders.has(text));
    return filled.length > 0 && filled.every((text) => numberText.test(text));
  });
}

/** A cell's text; markup with elements in it is never a bare number. */
function textOf(cell: Cell): string {
  const text = typeof cell === 'object' ? cell.html : String(cell);
  return text.includes('<') ? '<markup>' : text.replace(/\s+/g, ' ').trim();
}
