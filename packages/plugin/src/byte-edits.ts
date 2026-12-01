import type { FileSystem, FixStep, Signal } from './contract.ts';

/**
 * A tool's replacement of a byte range of a file (UTF-8 offsets, end exclusive), with the text the
 * range held when the tool read it and the rest of the lines around it, so the edit still applies
 * where earlier fixes moved its lines, and is refused once its text changed.
 */
export interface ByteEdit {
  start: number;
  end: number;
  before: string;
  after: string;
  /** The text from the start of the range's first line to the range. */
  prefix: string;
  /** The text from the range to the end of its last line. */
  suffix: string;
}

/** The edit replacing the bytes from `start` to `end` of `content` by `after`. */
export function byteEdit(content: string, start: number, end: number, after: string): ByteEdit {
  const bytes = bytesOf(content);
  const lineStart = start === 0 ? 0 : bytes.lastIndexOf('\n', start - 1) + 1;
  const lineEnd = bytes.indexOf('\n', end);
  const text = (from: number, to: number) => bytes.subarray(from, to).toString();
  return {
    start,
    end,
    before: text(start, end),
    after,
    prefix: text(lineStart, start),
    suffix: text(end, lineEnd === -1 ? bytes.length : lineEnd),
  };
}

/** The content with the edits applied, or undefined when one is not found once or two overlap. */
export function withByteEdits(content: string, edits: readonly ByteEdit[]): string | undefined {
  const bytes = bytesOf(content);
  const ranges = edits.map((edit) => located(bytes, edit));
  if (ranges.some((range) => range === undefined)) return undefined;
  const sorted = (ranges as Located[]).toSorted((a, b) => b.start - a.start || b.end - a.end);
  if (sorted.some((range, index) => index > 0 && range.end > (sorted[index - 1]?.start ?? 0)))
    return undefined;
  return sorted
    .reduce(
      (text, range) =>
        Buffer.concat([
          text.subarray(0, range.start),
          bytesOf(range.after),
          text.subarray(range.end),
        ]),
      bytes,
    )
    .toString();
}

/**
 * The deterministic fix of a signal whose `value.edits` holds a tool's edits of the file at its
 * location; nothing when the file changed under them.
 */
export async function byteEditsFix(signal: Signal, fs: FileSystem): Promise<FixStep[]> {
  const path = signal.location?.path ?? '';
  const edits = signal.value.edits as ByteEdit[] | undefined;
  const content = path && edits ? await fs.read(path) : undefined;
  const edited = content === undefined ? undefined : withByteEdits(content, edits ?? []);
  return edited === undefined ? [] : [{ path, content: edited }];
}

interface Located {
  start: number;
  end: number;
  after: string;
}

/** Where the edit's text is now: at its offsets when its lines are still there, else their one occurrence. */
function located(bytes: Buffer, edit: ByteEdit): Located | undefined {
  const lines = bytesOf(edit.prefix + edit.before + edit.suffix);
  const at = edit.start - Buffer.byteLength(edit.prefix);
  const inPlace = at >= 0 && at + lines.length <= bytes.length;
  const stayed = inPlace && bytes.subarray(at, at + lines.length).equals(lines);
  const found = stayed ? at : onlyIndex(bytes, lines);
  if (found === undefined) return undefined;
  const start = found + Buffer.byteLength(edit.prefix);
  return { start, end: start + Buffer.byteLength(edit.before), after: edit.after };
}

function onlyIndex(bytes: Buffer, part: Buffer): number | undefined {
  const first = bytes.indexOf(part);
  return first !== -1 && bytes.indexOf(part, first + 1) === -1 ? first : undefined;
}

function bytesOf(text: string): Buffer {
  return Buffer.from(text, 'utf8');
}
