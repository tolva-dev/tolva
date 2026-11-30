import { blobUpdates, keyedEntries } from './blob-updates.ts';
import type { ChangedLines, DependencyUpdate } from './dependency-updates.ts';

/** How a lockfile names its entries and their versions, line by line (lines come trimmed). */
export interface KeyedLines {
  /** The entry a line starts or names, `''` when it starts an unnamed one, else undefined. */
  key(line: string, current: string): string | undefined;
  /** The version a line sets, as group 1. */
  version: RegExp;
}

const packageTables: KeyedLines = {
  key: keyLine(/^(?:name = "([^"]+)"|\[\[package\]\])$/),
  version: /^version = "([^"]+)"$/,
};

/**
 * Updates in a lockfile of `[[package]]` tables, as Cargo.lock, uv.lock, and poetry.lock: the
 * packages whose version differs between the whole base and head files, else a changed `version`
 * line named by the `name` line before it in the same hunk.
 */
export function tableUpdates(file: ChangedLines, ecosystem: string): DependencyUpdate[] {
  return (
    blobUpdates(file, ecosystem, (text) => keyedEntries(text, packageTables)) ??
    keyedUpdates(file, ecosystem, packageTables)
  );
}

/**
 * Updates in a lockfile whose entries name themselves before their version, as composer.lock or
 * packages.lock.json: a changed version line, named by the key the lines before it in the same hunk
 * set. Best effort: an entry whose key is outside the hunk is not read.
 */
export function keyedUpdates(
  file: ChangedLines,
  ecosystem: string,
  lines: KeyedLines,
): DependencyUpdate[] {
  const versions = (file.hunks ?? []).map((hunk) => hunkVersions(hunk, lines));
  const before = new Map(versions.flatMap((hunk) => hunk.removed));
  const after = new Map(versions.flatMap((hunk) => hunk.added));
  return [...after].flatMap(([name, to]) => {
    const from = before.get(name);
    return from && from !== to ? [{ ecosystem, name, from, to, path: file.path }] : [];
  });
}

/** A `key` that sets the entry to group 1 of `pattern`, or `''` when the match has no group 1. */
export function keyLine(pattern: RegExp): KeyedLines['key'] {
  return (line) => {
    const match = pattern.exec(line);
    return match ? (match[1] ?? '') : undefined;
  };
}

type Pair = [string, string];

function hunkVersions(hunk: string[], lines: KeyedLines): { removed: Pair[]; added: Pair[] } {
  const state = { old: '', new: '', removed: [] as Pair[], added: [] as Pair[] };
  hunk.forEach((line) => {
    const sign = line[0];
    const body = line.slice(1).trim();
    if (sign !== '+') state.old = lines.key(body, state.old) ?? state.old;
    if (sign !== '-') state.new = lines.key(body, state.new) ?? state.new;
    const version = lines.version.exec(body)?.[1];
    if (version && sign === '-' && state.old) state.removed.push([state.old, version]);
    if (version && sign === '+' && state.new) state.added.push([state.new, version]);
  });
  return state;
}
