const statusIcons = { pass: '✅', fail: '❌', pending: '⏳', info: 'ℹ️', none: '➖' } as const;

export type SectionStatus = 'pass' | 'fail' | 'pending' | 'info' | 'none';

/** One check, rendered collapsed with its result in the summary line. */
export interface Section {
  status: SectionStatus;
  title: string;
  result: string;
  body: string[];
}

export const severityBadges = { high: '🔴 high', medium: '🟠 medium', low: '🟡 low' } as const;

export function details({ status, title, result, body }: Section): string[] {
  return [
    '<details>',
    `<summary>${statusIcons[status]} <b>${title}</b> · ${result}</summary>`,
    '',
    ...body.slice(0, body.findLastIndex((line) => line !== '') + 1),
    '',
    '</details>',
    '',
  ];
}

export function table(header: readonly string[], rows: readonly string[][]): string[] {
  if (rows.length === 0) return [];
  return [row(header), row(header.map(() => '---')), ...rows.map(row)];
}

/** The first `max` items, and a line saying how many were left out. */
export function capped<T>(
  items: readonly T[],
  max: number,
  render: (item: T) => string,
  noun: string,
): string[] {
  return [...items.slice(0, max).map(render), ...more(items.length - max, noun)];
}

export function more(count: number, noun: string): string[] {
  return count > 0 ? [`- … ${count} more ${noun}`] : [];
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

function row(cells: readonly string[]): string {
  return `| ${cells.map((cell) => cell.replaceAll('|', '\\|').replaceAll('\n', ' ')).join(' | ')} |`;
}
