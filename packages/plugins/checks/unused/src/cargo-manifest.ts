/** The 1-based line where `[dependencies]` of a Cargo.toml declares `name`, if it does. */
export function crateLine(text: string, name: string): number | undefined {
  const [first] = entryRanges(text.split('\n'), name);
  return first && first.start + 1;
}

/**
 * The Cargo.toml text without `name` in `[dependencies]`, every other line kept as it was;
 * undefined when it is not declared there.
 */
export function withoutCrate(text: string, name: string): string | undefined {
  const lines = text.split('\n');
  const ranges = entryRanges(lines, name);
  if (ranges.length === 0) return undefined;
  const removed = new Set(ranges.flatMap(({ start, end }) => indexes(start, end)));
  return lines.filter((_, index) => !removed.has(index)).join('\n');
}

interface Range {
  start: number;
  end: number;
}

function entryRanges(lines: string[], name: string): Range[] {
  const table = lines.findIndex((line) => headerOf(line) === `dependencies.${name}`);
  if (table >= 0) return [tableRange(lines, table)];
  const section = lines.findIndex((line) => headerOf(line) === 'dependencies');
  if (section < 0) return [];
  const end = nextHeader(lines, section + 1);
  const key = new RegExp(`^\\s*(?:${escaped(name)}|"${escaped(name)}"|'${escaped(name)}')\\s*[=.]`);
  return indexes(section + 1, end)
    .filter((index) => key.test(lines[index] ?? ''))
    .map((start) => ({ start, end: valueEnd(lines, start) }));
}

/** A `[dependencies.name]` table up to the next header; at the end of the file, its blank lines stay. */
function tableRange(lines: string[], start: number): Range {
  const end = nextHeader(lines, start + 1);
  if (end < lines.length) return { start, end };
  const last = lines.findLastIndex((line) => line.trim() !== '');
  const blankBefore = start > 0 && lines[start - 1]?.trim() === '' ? 1 : 0;
  return { start: start - blankBefore, end: last + 1 };
}

/** The line after a key's value, which may span lines inside brackets or braces. */
function valueEnd(lines: string[], start: number): number {
  const running = lines
    .slice(start)
    .map(depth)
    .reduce<number[]>((sums, change) => [...sums, (sums.at(-1) ?? 0) + change], []);
  const closed = running.findIndex((sum) => sum <= 0);
  return start + (closed < 0 ? running.length - 1 : closed) + 1;
}

/** Open minus closed brackets and braces outside strings and comments. */
function depth(line: string): number {
  const code = line.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""').replace(/#.*$/, '');
  return [...code].reduce(
    (sum, char) => sum + ('[{'.includes(char) ? 1 : ']}'.includes(char) ? -1 : 0),
    0,
  );
}

/** The table name of a `[name]` header line (not an array of tables), quotes and spaces removed. */
function headerOf(line: string): string | undefined {
  const text = line.trimStart();
  const close = text.indexOf(']');
  if (!text.startsWith('[') || close < 0) return undefined;
  const rest = text.slice(close + 1).trim();
  const inner = text.slice(1, close);
  if ((rest && !rest.startsWith('#')) || inner.includes('[') || !inner.trim()) return undefined;
  return inner
    .split('.')
    .map((part) => part.trim())
    .join('.')
    .replaceAll('"', '')
    .replaceAll("'", '');
}

function nextHeader(lines: string[], from: number): number {
  const found = indexes(from, lines.length).find((index) => /^\s*\[/.test(lines[index] ?? ''));
  return found ?? lines.length;
}

function indexes(start: number, end: number): number[] {
  return Array.from({ length: Math.max(0, end - start) }, (_, offset) => start + offset);
}

function escaped(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
