/**
 * A run of lines: prose, a fence line (opening or closing), or the code between fences. Fence lines
 * are blocks of their own so nothing done to the code can reach them.
 */
export interface Block {
  kind: 'prose' | 'fence' | 'code';
  text: string;
}

/**
 * The text split at fenced code blocks: backtick or tilde fences of three or more, an info string
 * allowed, closed by a fence of the same character at least as long; an unclosed fence runs to the
 * end. Lines that may belong to an HTML block (one starting with `<`, or ending a comment) open no
 * fence until the next blank line, since GitHub would not read one there.
 */
export function blocks(text: string): Block[] {
  const start: Scan = { blocks: [], fence: null, html: false };
  return lines(text).reduce(step, start).blocks;
}

interface Fence {
  char: string;
  length: number;
}

interface Scan {
  blocks: Block[];
  fence: Fence | null;
  html: boolean;
}

function step(scan: Scan, line: string): Scan {
  if (scan.fence) {
    const closes = isClosing(line, scan.fence);
    return {
      ...scan,
      blocks: added(scan.blocks, closes ? 'fence' : 'code', line),
      fence: closes ? null : scan.fence,
    };
  }
  const fence = scan.html ? null : opening(line);
  if (fence) return { blocks: added(scan.blocks, 'fence', line), fence, html: false };
  const html = line.trim() === '' ? false : scan.html || mayOpenHtml(line);
  return { blocks: added(scan.blocks, 'prose', line), fence: null, html };
}

function added(all: Block[], kind: Block['kind'], line: string): Block[] {
  const last = all.at(-1);
  if (last?.kind !== kind || kind === 'fence') all.push({ kind, text: line });
  else last.text += line;
  return all;
}

function opening(line: string): Fence | null {
  const body = unindented(line);
  const char = body.charAt(0);
  if (char !== '`' && char !== '~') return null;
  const length = runLength(body, char);
  if (length < 3) return null;
  return char === '`' && body.slice(length).includes('`') ? null : { char, length };
}

function isClosing(line: string, fence: Fence): boolean {
  const body = unindented(line);
  const length = runLength(body, fence.char);
  return length >= fence.length && body.slice(length).trim() === '';
}

function mayOpenHtml(line: string): boolean {
  return unindented(line).startsWith('<') || line.includes('-->');
}

function unindented(line: string): string {
  const spaces = runLength(line, ' ');
  return spaces > 3 ? '' : line.slice(spaces);
}

function runLength(text: string, char: string): number {
  const end = [...text].findIndex((each) => each !== char);
  return end < 0 ? text.length : end;
}

function lines(text: string): string[] {
  return text
    .split('\n')
    .map((line, index, all) => (index < all.length - 1 ? `${line}\n` : line))
    .filter((line) => line !== '');
}
