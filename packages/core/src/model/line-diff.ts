const maxLinesPerSide = 8;
const maxLineLength = 200;

/**
 * A compact diff of two texts: the lines between their common start and common end, base lines
 * as `-` and head lines as `+`, each side capped. Empty when the texts are equal.
 */
export function lineDiff(base: string, head: string): string[] {
  if (base === head) return [];
  const [before, after] = [base.split('\n'), head.split('\n')];
  const start = commonLength(before, after);
  const end = commonLength(before.slice(start).reverse(), after.slice(start).reverse());
  return [
    `@@ line ${start + 1} @@`,
    ...side('-', before.slice(start, before.length - end)),
    ...side('+', after.slice(start, after.length - end)),
  ];
}

function commonLength(a: readonly string[], b: readonly string[]): number {
  const index = a.findIndex((line, i) => i >= b.length || line !== b[i]);
  return index === -1 ? Math.min(a.length, b.length) : index;
}

function side(sign: string, lines: readonly string[]): string[] {
  const shown = lines.slice(0, maxLinesPerSide).map((line) => `${sign} ${clipped(line)}`);
  const left = lines.length - maxLinesPerSide;
  return left > 0 ? [...shown, `${sign} … ${left} more line(s)`] : shown;
}

function clipped(line: string): string {
  return line.length > maxLineLength ? `${line.slice(0, maxLineLength)}…` : line;
}
