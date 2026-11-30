import { withoutMarkers } from './marker-strip.ts';
import { mentionAt } from './mention.ts';
import { nextOf, plain, type Scan } from './prose-scan.ts';

/** Each reads one construct at the scan's index and moves past it, or returns false. */
export type Reader = (scan: Scan) => boolean;

const comment: Reader = (scan) => {
  if (!scan.text.startsWith('<!--', scan.index)) return false;
  const end = scan.text.indexOf('-->', scan.index + 4);
  const keepNewline = scan.text.endsWith('\n') ? 1 : 0;
  scan.index = end < 0 ? scan.text.length - keepNewline : end + 3;
  return true;
};

const escape: Reader = (scan) => {
  const next = scan.text.charAt(scan.index + 1);
  if (scan.text[scan.index] !== '\\' || !/^[!-/:-@[-`{-~]$/.test(next)) return false;
  if (next === '@') scan.index += 1;
  else plain(scan, `\\${next}`, 2);
  return true;
};

const backticks: Reader = (scan) => {
  if (scan.text[scan.index] !== '`') return false;
  const end = scan.literal ? undefined : scan.spans.get(scan.index);
  if (end === undefined) return stray(scan);
  const span = scan.text.slice(scan.index, end);
  if (withoutMarkers(span) === span) scan.parts.push({ text: span, whole: true });
  scan.index = end;
  return true;
};

const mention: Reader = (scan) => {
  const found = scan.text[scan.index] === '@' ? mentionAt(scan.text, scan.index) : '';
  if (!found) return false;
  scan.parts.push({ text: wrapped(scan, found), whole: true });
  scan.index += found.length;
  return true;
};

const html: Reader = (scan) => {
  if (scan.text[scan.index] !== '<' || !/^[A-Za-z/]$/.test(scan.text.charAt(scan.index + 1))) {
    return false;
  }
  Object.assign(scan, { html: true, literal: true });
  plain(scan, '<', 1);
  return true;
};

const destination: Reader = (scan) => {
  if (!scan.text.startsWith('](', scan.index)) return false;
  const end = Math.min(nextOf(scan, ')'), nextOf(scan, '\n'));
  if (nextOf(scan, '`') < end) scan.literal = true;
  plain(scan, '](', 2);
  return true;
};

const newline: Reader = (scan) => {
  if (scan.text[scan.index] !== '\n') return false;
  const blank = scan.text.slice(scan.lineStart, scan.index).trim() === '';
  if (blank) Object.assign(scan, { literal: false, html: false });
  scan.lineStart = scan.index + 1;
  plain(scan, '\n', 1);
  return true;
};

export const readers: readonly Reader[] = [
  comment,
  escape,
  backticks,
  mention,
  html,
  destination,
  newline,
];

function stray(scan: Scan): boolean {
  let end = scan.index;
  while (scan.text[end] === '`') end += 1;
  scan.literal = true;
  plain(scan, scan.text.slice(scan.index, end), end - scan.index);
  return true;
}

function wrapped(scan: Scan, handle: string): string {
  if (scan.html) return `<code>${handle}</code>`;
  const fence = '`'.repeat(scan.literal ? scan.longest + 1 : 1);
  const before = scan.parts.at(-1)?.text.endsWith('`') ? ' ' : '';
  const after = scan.text[scan.index + handle.length] === '`' ? ' ' : '';
  return `${before}${fence}${handle}${fence}${after}`;
}
