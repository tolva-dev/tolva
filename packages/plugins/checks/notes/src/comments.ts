import { cLikeComments, hashComments, type CommentMarkers, type Ecosystem } from '@tolva/plugin';

export interface Note {
  keyword: string;
  text: string;
}

export interface Markers {
  /** Markers that start a comment anywhere outside a string. */
  inline: string[];
  /** Markers that start a comment only at the start of a line, such as `*` inside a block comment. */
  leading: string[];
}

const quotes = new Set(['"', "'", '`']);

/** File formats, and languages without an ecosystem plugin; the ecosystems declare the rest. */
const neutral: CommentMarkers[] = [
  { ...cLikeComments, extensions: ['zig', 'proto', 'css', 'scss', 'less'] },
  { ...hashComments, extensions: 'pl pm r cr nim tf hcl yml yaml toml'.split(' ') },
  { ...hashComments, names: ['Makefile'] },
  { inline: ['--'], extensions: ['sql', 'lua', 'hs', 'elm'] },
  { inline: [';'], extensions: ['clj', 'cljs', 'el', 'lisp', 'scm'] },
  { inline: ['%'], extensions: ['erl', 'tex'] },
  { inline: ['<!--'], extensions: ['html', 'xml'] },
];

/** The comment markers of a file by its name, or undefined for a format without known comments. */
export type MarkersOf = (path: string) => Markers | undefined;

/** Markers by file name, then by extension; the first ecosystem to name one wins. */
export function markersOf(ecosystems: readonly Ecosystem[]): MarkersOf {
  const specs = [...ecosystems.flatMap((each) => each.commentMarkers ?? []), ...neutral];
  const byName = keyed(specs, (spec) => spec.names);
  const byExtension = keyed(specs, (spec) => spec.extensions);
  return (path) => {
    const name = path.split('/').at(-1) ?? '';
    const extension = name.includes('.') ? name.split('.').at(-1) : undefined;
    return byName.get(name) ?? (extension ? byExtension.get(extension) : undefined);
  };
}

function keyed(specs: CommentMarkers[], keys: (spec: CommentMarkers) => string[] | undefined) {
  const entries = specs.flatMap((spec) =>
    (keys(spec) ?? []).map(
      (key) => [key, { inline: spec.inline, leading: spec.leading ?? [] }] as const,
    ),
  );
  return new Map(entries.toReversed());
}

const keywords = 'TODO|FIXME|XXX|HACK';
const leadingNote = new RegExp(`^@?(${keywords})\\b(?:\\([^)]*\\))?[\\s:-]*(.*)$`);
const taggedNote = new RegExp(`\\b(${keywords})(?:\\([^)]*\\))?:\\s*(.*)$`);
const anyKeyword = new RegExp(keywords);

/** Whether the text names a note keyword at all; text that does not holds no note. */
export function mayHoldNote(text: string): boolean {
  return anyKeyword.test(text);
}

/** The TODO-style note in a line's comment: the keyword opens the comment or is followed by a colon. */
export function noteIn(line: string, markers: Markers): Note | undefined {
  const comment = commentOf(line, markers);
  if (comment === undefined) return undefined;
  const body = comment.replace(/^[\s/*#!;%<-]*/, '');
  const match = leadingNote.exec(body) ?? taggedNote.exec(body);
  if (!match) return undefined;
  const text = withoutCommentEnd((match[2] ?? '').trim());
  return { keyword: match[1] ?? '', text };
}

const commentEnds = ['*/', '-->', '--!>'];

/** The note text without a block comment's closing token on the same line. */
function withoutCommentEnd(text: string): string {
  const end = commentEnds.find((token) => text.endsWith(token));
  return end ? text.slice(0, -end.length).trimEnd() : text;
}

function commentOf(line: string, markers: Markers): string | undefined {
  const indent = line.length - line.trimStart().length;
  const leading = markers.leading.find((marker) => line.startsWith(marker, indent));
  if (leading) return line.slice(indent + leading.length);
  const start = inlineStart(line, markers.inline);
  return start === undefined ? undefined : line.slice(start);
}

/** Where the first inline marker outside a quoted string starts; strings are skipped best-effort. */
function inlineStart(line: string, markers: string[]): number | undefined {
  let quote: string | undefined;
  for (let index = 0; index < line.length; index++) {
    const char = line[index] ?? '';
    if (quote && char === '\\') index++;
    else if (quote) quote = char === quote ? undefined : quote;
    else if (quotes.has(char)) quote = char;
    else if (markers.some((marker) => line.startsWith(marker, index))) return index;
  }
  return undefined;
}
