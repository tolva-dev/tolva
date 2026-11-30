import type { ChangedLines, DependencyUpdate } from './dependency-updates.ts';
import type { KeyedLines } from './table-updates.ts';

/** A dependency a whole file lists: its name and version. */
export type Entry = readonly [name: string, version: string];

/** The entries a whole file lists, in order; undefined when the file cannot be read. */
export type EntryParser = (text: string) => Entry[] | undefined;

/**
 * Updates between the entries a file lists at the base and at the head, as `parse` reads them. A
 * name listed on both sides pairs each version that left with one that came, in version order, so a
 * lockfile holding two versions of a package reads the one that moved. Undefined when a side is
 * missing or unreadable: the reader falls back to the hunks.
 */
export function blobUpdates(
  file: ChangedLines,
  ecosystem: string,
  parse: EntryParser,
): DependencyUpdate[] | undefined {
  const before = file.base === undefined ? undefined : parse(file.base);
  const after = file.head === undefined ? undefined : parse(file.head);
  if (!before || !after) return undefined;
  const old = grouped(before);
  return [...grouped(after)].flatMap(([name, versions]) =>
    moves(old.get(name) ?? [], versions).map(([from, to]) => ({
      ...{ ecosystem, name, from, to },
      path: file.path,
    })),
  );
}

/** The entries a whole file lists by a reader's key and version lines, from `start` on. */
export function keyedEntries(text: string, lines: KeyedLines, start = ''): Entry[] {
  const state = { key: start, entries: [] as Entry[] };
  text.split('\n').forEach((raw) => {
    const line = raw.trim();
    state.key = lines.key(line, state.key) ?? state.key;
    const version = lines.version.exec(line)?.[1];
    if (version && state.key) state.entries.push([state.key, version]);
  });
  return state.entries;
}

/** The entries `pick` reads from a JSON file; undefined when the file is not JSON. */
export function jsonEntries(text: string, pick: (json: unknown) => Entry[]): Entry[] | undefined {
  try {
    return pick(JSON.parse(text));
  } catch {
    return undefined;
  }
}

/** The `[name, version]` pairs a line pattern matches by group 1 and group 2, line by line. */
export function lineEntries(text: string, pattern: RegExp): Entry[] {
  return text.split(/\r?\n/).flatMap((line) => {
    const match = pattern.exec(line);
    return match?.[1] && match[2] ? [[match[1], match[2]] as const] : [];
  });
}

function grouped(entries: Entry[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  entries.forEach(([name, version]) =>
    map.set(name, [...new Set([...(map.get(name) ?? []), version])]),
  );
  return map;
}

function moves(before: string[], after: string[]): [string, string][] {
  const left = sorted(before.filter((version) => !after.includes(version)));
  const came = sorted(after.filter((version) => !before.includes(version)));
  return left.flatMap((from, index) => {
    const to = came[index];
    return to ? [[from, to] as [string, string]] : [];
  });
}

function sorted(versions: string[]): string[] {
  return [...versions].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
}
