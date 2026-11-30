export interface LineOp {
  kind: ' ' | '-' | '+';
  line: string;
}

const maxCells = 4_000_000;

/** The edit from `a` to `b` line by line: a longest common subsequence, else a whole replacement. */
export function lineDiff(a: string[], b: string[]): LineOp[] {
  const head = commonLength(a, b);
  const tail = commonLength(a.slice(head).reverse(), b.slice(head).reverse());
  const middleA = a.slice(head, a.length - tail);
  const middleB = b.slice(head, b.length - tail);
  const middle =
    middleA.length * middleB.length > maxCells
      ? [...ops('-', middleA), ...ops('+', middleB)]
      : lcsOps(middleA, middleB);
  return [...ops(' ', a.slice(0, head)), ...middle, ...ops(' ', a.slice(a.length - tail))];
}

/** Unified diff hunks with `context` unchanged lines around each change. */
export function unifiedHunks(edits: LineOp[], context = 3): string[] {
  const numbered = numberedOps(edits);
  const changed = numbered.flatMap((op, index) => (op.kind === ' ' ? [] : [index]));
  const groups = changed.reduce<[number, number][]>((all, index) => {
    const last = all.at(-1);
    if (last && index - last[1] <= context * 2) last[1] = index;
    else all.push([index, index]);
    return all;
  }, []);
  return groups.flatMap(([first, last]) => {
    const slice = numbered.slice(Math.max(0, first - context), last + context + 1);
    return [hunkHeader(slice), ...slice.map((op) => `${op.kind}${op.line}`)];
  });
}

function commonLength(a: string[], b: string[]): number {
  const index = a.findIndex((line, i) => line !== b[i]);
  return Math.min(index === -1 ? a.length : index, b.length);
}

function ops(kind: LineOp['kind'], lines: string[]): LineOp[] {
  return lines.map((line) => ({ kind, line }));
}

function lcsOps(a: string[], b: string[]): LineOp[] {
  const at = lcsTable(a, b);
  const result: LineOp[] = [];
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length) {
    const kind = nextKind(a, b, i, j, at);
    result.push({ kind, line: (kind === '+' ? b[j] : a[i]) ?? '' });
    if (kind !== '+') i++;
    if (kind !== '-') j++;
  }
  return result;
}

function nextKind(a: string[], b: string[], i: number, j: number, at: Lookup): LineOp['kind'] {
  if (i < a.length && j < b.length && a[i] === b[j]) return ' ';
  if (i < a.length && (j === b.length || at(i + 1, j) >= at(i, j + 1))) return '-';
  return '+';
}

type Lookup = (i: number, j: number) => number;

function lcsTable(a: string[], b: string[]): Lookup {
  const width = b.length + 1;
  const table = new Uint32Array((a.length + 1) * width);
  const at = (i: number, j: number) => table[i * width + j] ?? 0;
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      table[i * width + j] =
        a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
  return at;
}

type Numbered = LineOp & { a: number; b: number };

function numberedOps(edits: LineOp[]): Numbered[] {
  let [a, b] = [1, 1];
  return edits.map((op) => {
    const numbered = { ...op, a, b };
    if (op.kind !== '+') a++;
    if (op.kind !== '-') b++;
    return numbered;
  });
}

function hunkHeader(slice: Numbered[]): string {
  const countA = slice.filter((op) => op.kind !== '+').length;
  const countB = slice.filter((op) => op.kind !== '-').length;
  const startA =
    countA === 0 ? (slice[0]?.a ?? 1) - 1 : (slice.find((op) => op.kind !== '+')?.a ?? 0);
  const startB =
    countB === 0 ? (slice[0]?.b ?? 1) - 1 : (slice.find((op) => op.kind !== '-')?.b ?? 0);
  return `@@ -${startA},${countA} +${startB},${countB} @@`;
}
