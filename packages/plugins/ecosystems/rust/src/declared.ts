import type { DeclaredPackages, Locked } from '@tolva/plugin';

/**
 * The workspace of a Cargo.lock: its members are the packages without a `source`, and what they
 * depend on outside the workspace is direct, at the version the entry names or the one locked.
 */
export function cargoDeclared(text: string): DeclaredPackages {
  const tables = text.split('[[package]]').slice(1).map(tableOf);
  const members = tables.filter((table) => !table.source);
  const workspace = new Set(members.map((table) => table.name));
  const locked = (name: string) => tables.filter((table) => table.name === name);
  const direct = members
    .flatMap((table) => table.dependencies)
    .filter(([name]) => name && !workspace.has(name))
    .flatMap(([name = '', version]) =>
      version
        ? [{ name, version }]
        : locked(name).map((table) => ({ name, version: table.version })),
    );
  return { direct: unique(direct), workspace: [...workspace].toSorted() };
}

interface Table {
  name: string;
  version: string;
  source?: string;
  /** Each entry's name and, when the lockfile names it, version. */
  dependencies: string[][];
}

function tableOf(table: string): Table {
  const lines = table.split('\n').map((line) => line.trim());
  const field = (key: string) =>
    lines
      .find((line) => line.startsWith(`${key} = `))
      ?.slice(key.length + 3)
      .replaceAll('"', '');
  const start = lines.findIndex((line) => line.startsWith('dependencies = ['));
  const end = lines.findIndex((line, index) => index > start && line.startsWith(']'));
  const entries = start === -1 ? [] : lines.slice(start + 1, end);
  const source = field('source');
  return {
    name: field('name') ?? '',
    version: field('version') ?? '',
    ...(source && { source }),
    dependencies: entries.map((entry) => entry.replaceAll('"', '').replace(/,$/, '').split(' ')),
  };
}

function unique(entries: Locked[]): Locked[] {
  const byKey = new Map(entries.map((entry) => [`${entry.name} ${entry.version}`, entry]));
  return [...byKey.keys()].toSorted().flatMap((key) => byKey.get(key) ?? []);
}
