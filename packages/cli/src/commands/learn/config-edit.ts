import { isSeq, parseDocument, stringify } from 'yaml';
import type { IgnoreEntry } from './compile.ts';

export const configPath = '.tolva/config.yml';

export function withIgnores(existing: string | undefined, entries: IgnoreEntry[]): string {
  if (!existing?.trim()) return stringify({ improve: { ignore: entries } });
  const document = parseDocument(existing);
  const ignore = document.getIn(['improve', 'ignore']);
  const nodes = entries.map((entry) => document.createNode(entry));
  if (isSeq(ignore)) nodes.forEach((node) => ignore.add(node));
  else document.setIn(['improve', 'ignore'], document.createNode(entries));
  return String(document);
}
