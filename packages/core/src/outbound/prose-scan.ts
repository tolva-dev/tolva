export interface Segment {
  text: string;
  /** A code span that must not be cut, or the text after the cut would turn back into prose. */
  whole: boolean;
}

/** The state of one pass over a block of prose. */
export interface Scan {
  readonly text: string;
  index: number;
  lineStart: number;
  parts: Segment[];
  readonly next: Map<string, number>;
  readonly spans: Map<number, number>;
  readonly longest: number;
  /** Spans are no longer trusted: a mention's span is made longer than any run, so none pairs it. */
  literal: boolean;
  /** HTML was seen, where backticks may be plain text: a mention is wrapped in `<code>`. */
  html: boolean;
}

export function plain(scan: Scan, text: string, consumed: number) {
  const last = scan.parts.at(-1);
  if (last && !last.whole) last.text += text;
  else scan.parts.push({ text, whole: false });
  scan.index += consumed;
}

/** The next position of `char` from the scan's index, remembered so repeated looks stay linear. */
export function nextOf(scan: Scan, char: string): number {
  const known = scan.next.get(char);
  if (known !== undefined && known >= scan.index) return known;
  const found = scan.text.indexOf(char, scan.index);
  const position = found < 0 ? Infinity : found;
  scan.next.set(char, position);
  return position;
}
