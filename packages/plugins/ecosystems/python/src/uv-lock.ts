import type { DeclaredPackages, Locked } from '@tolva/plugin';
import { normalizedName, packageTables, stringField, type PackageTable } from './toml-lines.ts';

/** The packages of a uv.lock: the name and version of each `[[package]]` table. */
export function uvPackages(text: string): Locked[] {
  return packageTables(text).flatMap(lockedOf);
}

/**
 * The workspace of a uv.lock: its members are the packages with a local source (editable,
 * virtual, directory), and what they depend on outside it, dev and optional groups included, is
 * direct, at the version the entry names or every one locked.
 */
export function uvDeclared(text: string): DeclaredPackages {
  const tables = packageTables(text);
  const members = tables.filter(isLocal);
  const workspace = new Set(members.flatMap((table) => nameOf(table) ?? []).map(normalizedName));
  const locked = tables.flatMap(lockedOf);
  const direct = members
    .flatMap(dependenciesOf)
    .filter(({ name }) => !workspace.has(normalizedName(name)))
    .flatMap(({ name, version }) =>
      version
        ? [{ name, version }]
        : locked.filter((each) => normalizedName(each.name) === normalizedName(name)),
    );
  return { direct: unique(direct), workspace: [...workspace].toSorted() };
}

function nameOf({ head }: PackageTable): string | undefined {
  return stringField(head, 'name');
}

function lockedOf(table: PackageTable): Locked[] {
  const [name, version] = [nameOf(table), stringField(table.head, 'version')];
  return name && version ? [{ name, version }] : [];
}

function isLocal({ head }: PackageTable): boolean {
  return /^source\s*=\s*\{\s*(editable|virtual|directory)\s*=/m.test(head.join('\n'));
}

const dependencyTables = ['package.optional-dependencies', 'package.dev-dependencies'];

/** The `{ name = "x", version = "1" }` entries of its dependency arrays, not of its metadata. */
function dependenciesOf({ head, subtables }: PackageTable): { name: string; version?: string }[] {
  const groups = dependencyTables.flatMap((header) => subtables.get(header) ?? []);
  const start = head.findIndex((line) => /^dependencies\s*=/.test(line));
  const text = [...(start === -1 ? [] : head.slice(start)), ...groups].join('\n');
  return [...text.matchAll(/\{\s*name\s*=\s*"([^"]+)"(?:\s*,\s*version\s*=\s*"([^"]+)")?/g)].map(
    ([, name = '', version]) => ({ name, ...(version && { version }) }),
  );
}

function unique(entries: Locked[]): Locked[] {
  const byKey = new Map(entries.map((entry) => [`${entry.name} ${entry.version}`, entry]));
  return [...byKey.keys()].toSorted().flatMap((key) => byKey.get(key) ?? []);
}
