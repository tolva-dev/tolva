import { isDeepStrictEqual } from 'node:util';
import { isMap, isSeq, parseDocument, stringify, type Document, type Node } from 'yaml';
import type { IgnoreEntry } from './compile.ts';

export const configPath = '.tolva/config.yml';

/**
 * The config with `entries` appended to `improve.ignore`, as a text insertion that leaves every
 * other line as it was; the whole document is written again only when the insertion cannot be made.
 */
export function withIgnores(existing: string | undefined, entries: IgnoreEntry[]): string {
  if (!existing?.trim()) return stringify({ improve: { ignore: entries } }, { lineWidth: 0 });
  const document = parseDocument(existing);
  if (document.errors.length > 0) return rewritten(document, entries);
  const inserted = insertion(existing, document, entries);
  const expected = [...ignoresOf(document.toJS()), ...entries.map(defined)];
  return inserted !== undefined && isDeepStrictEqual(ignoresOf(parsed(inserted)), expected)
    ? inserted
    : rewritten(document, entries);
}

/** The `improve.ignore` entries of a parsed config, none when it has no list there. */
export function ignoresOf(config: unknown): unknown[] {
  const ignore = (config as { improve?: { ignore?: unknown } } | null)?.improve?.ignore;
  return Array.isArray(ignore) ? ignore : [];
}

function insertion(text: string, document: Document, entries: IgnoreEntry[]): string | undefined {
  const improve = document.get('improve', true) as Node | undefined;
  if (improve === undefined) return document.has('improve') ? undefined : appended(text, entries);
  if (!isMap(improve) || improve.flow || !improve.range) return undefined;
  const ignore = improve.get('ignore', true) as Node | undefined;
  if (ignore === undefined)
    return spliced(text, improve.range, block({ ignore: entries.map(defined) }));
  if (!isSeq(ignore) || ignore.flow || !ignore.range) return undefined;
  return spliced(text, ignore.range, block(entries.map(defined)));
}

function appended(text: string, entries: IgnoreEntry[]): string {
  const separator = text.endsWith('\n') ? '' : '\n';
  return `${text}${separator}${block({ improve: { ignore: entries.map(defined) } })}`;
}

/** `lines` indented to the collection's own column and inserted where the collection ends. */
function spliced(text: string, range: readonly number[], lines: string): string {
  const [start = 0, end = 0] = range;
  const column = start - text.lastIndexOf('\n', start - 1) - 1;
  const indented = lines.replace(/^(?=.)/gm, ' '.repeat(column));
  const separator = end === 0 || text[end - 1] === '\n' ? '' : '\n';
  return `${text.slice(0, end)}${separator}${indented}${text.slice(end)}`;
}

function block(value: unknown): string {
  return stringify(value, { lineWidth: 0 });
}

function rewritten(document: Document, entries: IgnoreEntry[]): string {
  const ignore = document.getIn(['improve', 'ignore']);
  const nodes = entries.map((entry) => document.createNode(defined(entry)));
  if (isSeq(ignore)) nodes.forEach((node) => ignore.add(node));
  else document.setIn(['improve', 'ignore'], document.createNode(entries.map(defined)));
  return document.toString({ lineWidth: 0 });
}

function parsed(text: string): unknown {
  try {
    return parseDocument(text).toJS();
  } catch {
    return undefined;
  }
}

/** The entry without its unset keys, as the YAML has it. */
function defined(entry: IgnoreEntry): IgnoreEntry {
  return Object.fromEntries(Object.entries(entry).filter(([, value]) => value !== undefined));
}
