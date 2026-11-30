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

const cLike: Markers = { inline: ['//', '/*'], leading: ['*'] };
const hash: Markers = { inline: ['#'], leading: [] };
const dashes: Markers = { inline: ['--'], leading: [] };
const semicolon: Markers = { inline: [';'], leading: [] };
const percent: Markers = { inline: ['%'], leading: [] };
const markup: Markers = { inline: ['<!--'], leading: [] };
const quotes = new Set(['"', "'", '`']);

const families: [Markers, string[]][] = [
  [
    cLike,
    'ts tsx mts cts js jsx mjs cjs java kt kts scala groovy gradle go rs c h cc cpp hpp cs swift dart zig proto css scss less'.split(
      ' ',
    ),
  ],
  [{ ...cLike, inline: [...cLike.inline, '#'] }, ['php']],
  [hash, 'py rb sh bash zsh fish pl pm r ex exs cr nim tf hcl yml yaml toml cmake'.split(' ')],
  [dashes, ['sql', 'lua', 'hs', 'elm']],
  [semicolon, ['clj', 'cljs', 'el', 'lisp', 'scm']],
  [percent, ['erl', 'tex']],
  [{ inline: ['<!--', '//', '/*'], leading: ['*'] }, ['vue', 'svelte']],
  [markup, ['html', 'xml']],
];
const byExtension = new Map(families.flatMap(([markers, exts]) => exts.map((e) => [e, markers])));
const byName = new Map([
  ['Dockerfile', hash],
  ['Makefile', hash],
  ['Rakefile', hash],
  ['Gemfile', hash],
]);

/** The comment markers of a file by its name, or undefined for a format without known comments. */
export function markersOf(path: string): Markers | undefined {
  const name = path.split('/').at(-1) ?? '';
  const extension = name.includes('.') ? name.split('.').at(-1) : undefined;
  return byName.get(name) ?? (extension ? byExtension.get(extension) : undefined);
}

const keywords = 'TODO|FIXME|XXX|HACK';
const leadingNote = new RegExp(`^@?(${keywords})\\b(?:\\([^)]*\\))?[\\s:-]*(.*)$`);
const taggedNote = new RegExp(`\\b(${keywords})(?:\\([^)]*\\))?:\\s*(.*)$`);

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
