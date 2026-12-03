import type { Declined } from '../improve/declined.ts';
import { known, type IgnoreEntry } from './compile.ts';

const reasonLength = 200;

/**
 * Turns the candidates Improve's fix agent declined (it found the findings wrong) into ignore
 * entries: the fingerprints it asked to suppress, else every fingerprint it was given, each once.
 * A blocked agent teaches nothing; its candidate only cools down.
 */
export function lessonsFromDeclines(declined: Declined[], ignore: IgnoreEntry[]): IgnoreEntry[] {
  const entries = declined.filter((each) => each.outcome === 'declined').flatMap(entriesOf);
  return entries
    .filter(
      (entry, index) => entries.findIndex((e) => e.fingerprint === entry.fingerprint) === index,
    )
    .filter((entry) => !known(entry, ignore));
}

function entriesOf({ rule, fingerprints, reason, suppress = [] }: Declined): IgnoreEntry[] {
  const named = suppress.filter((each) => fingerprints.includes(each.fingerprint));
  if (named.length > 0)
    return named.map(({ fingerprint, reason: why }) => ({
      rule,
      fingerprint,
      reason: oneLine(`the agent declined: ${why}`),
    }));
  return fingerprints.map((fingerprint) => ({ rule, fingerprint, reason: oneLine(reason) }));
}

function oneLine(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > reasonLength ? `${line.slice(0, reasonLength - 1)}…` : line;
}
