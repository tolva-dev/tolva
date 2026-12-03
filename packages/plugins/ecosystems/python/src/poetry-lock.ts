import type { DeclaredPackages, FileSystem, Locked } from '@tolva/plugin';
import { poetryEnvironment } from './environments.ts';
import { pyprojectDeclared } from './pyproject.ts';
import { normalizedName, packageTables, stringField, type PackageTable } from './toml-lines.ts';

/**
 * The packages of a poetry.lock: the name and version of each `[[package]]` table, with the
 * environments it is locked for (`markers`, else `python-versions`).
 */
export function poetryPackages(text: string): Locked[] {
  return packageTables(text).flatMap((table) => {
    const environment = poetryEnvironment(table);
    return lockedOf(table).map((locked) => (environment ? { ...locked, environment } : locked));
  });
}

/**
 * poetry.lock records no manifest, so the root pyproject.toml names the direct dependencies; local
 * directory packages are the repository's own.
 */
export async function poetryDeclared(text: string, fs: FileSystem): Promise<DeclaredPackages> {
  const tables = packageTables(text);
  const declared = pyprojectDeclared((await fs.read('pyproject.toml')) ?? '');
  const local = tables.filter(isLocal).flatMap(lockedOf);
  const own = new Set([...local.map((each) => normalizedName(each.name)), declared.name ?? '']);
  const direct = tables.flatMap(lockedOf).filter((each) => {
    const name = normalizedName(each.name);
    return declared.dependencies.has(name) && !own.has(name);
  });
  return { direct, workspace: [...new Set(local.map((each) => each.name))].toSorted() };
}

function lockedOf({ head }: PackageTable): Locked[] {
  const [name, version] = [stringField(head, 'name'), stringField(head, 'version')];
  return name && version ? [{ name, version }] : [];
}

function isLocal({ subtables }: PackageTable): boolean {
  const type = stringField(subtables.get('package.source') ?? [], 'type');
  return type === 'directory' || type === 'file';
}
