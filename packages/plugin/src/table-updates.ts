import type { ChangedLines, DependencyUpdate } from './dependency-updates.ts';

const nameLine = /^name = "([^"]+)"$/;
const versionLine = /^version = "([^"]+)"$/;

/**
 * Updates in a lockfile of `[[package]]` tables, as Cargo.lock, uv.lock, and poetry.lock: a changed
 * `version` line, named by the `name` line before it in the same hunk.
 */
export function tableUpdates(file: ChangedLines, ecosystem: string): DependencyUpdate[] {
  const versions = (file.hunks ?? []).map(hunkVersions);
  const before = new Map(versions.flatMap((hunk) => hunk.removed));
  const after = new Map(versions.flatMap((hunk) => hunk.added));
  return [...after].flatMap(([name, to]) => {
    const from = before.get(name);
    return from && from !== to ? [{ ecosystem, name, from, to, path: file.path }] : [];
  });
}

type Pair = [string, string];

function hunkVersions(lines: string[]): { removed: Pair[]; added: Pair[] } {
  const state = { old: '', new: '', removed: [] as Pair[], added: [] as Pair[] };
  lines.forEach((line) => {
    const sign = line[0];
    const body = line.slice(1).trim();
    const name = nameLine.exec(body)?.[1];
    if (name !== undefined || body === '[[package]]') {
      if (sign !== '+') state.old = name ?? '';
      if (sign !== '-') state.new = name ?? '';
    }
    const version = versionLine.exec(body)?.[1];
    if (version && sign === '-' && state.old) state.removed.push([state.old, version]);
    if (version && sign === '+' && state.new) state.added.push([state.new, version]);
  });
  return state;
}
