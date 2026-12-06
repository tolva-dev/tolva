import { posix } from 'node:path';
import {
  memberDirectories,
  tomlItems,
  tomlTables,
  type FileSystem,
  type TomlTable,
  type WorkspacePackage,
} from '@tolva/plugin';

const dependencyTables = ['dependencies', 'dev-dependencies', 'build-dependencies'];

/** The members of a Cargo workspace: `[workspace] members` without `exclude`. */
export async function cargoWorkspace(fs: FileSystem): Promise<WorkspacePackage[]> {
  const workspace = tablesOf(await fs.read('Cargo.toml')).find((t) => t.header === 'workspace');
  if (!workspace) return [];
  const listed = (key: string) => tomlItems(workspace.values.get(key) ?? '');
  const excluded = listed('exclude').map((glob) => `!${glob}`);
  const directories = await memberDirectories(
    fs,
    [...listed('members'), ...excluded],
    'Cargo.toml',
  );
  return Promise.all(
    directories.map(async (path) => memberOf(path, await fs.read(posix.join(path, 'Cargo.toml')))),
  );
}

function memberOf(path: string, text: string | undefined): WorkspacePackage {
  const tables = tablesOf(text);
  const name = tables.find((table) => table.header === 'package')?.values.get('name');
  return {
    name: name ? (tomlItems(name)[0] ?? path) : path,
    path,
    dependsOn: dependencyNames(tables),
  };
}

/** Keys of the dependency tables, and the crates of `[dependencies.name]` headers. */
function dependencyNames(tables: TomlTable[]): string[] {
  const names = tables.flatMap((table) => {
    if (dependencyTables.includes(table.header)) return [...table.values.keys()];
    const section = dependencyTables.find((name) => table.header.startsWith(`${name}.`));
    return section ? [table.header.slice(section.length + 1)] : [];
  });
  return [...new Set(names)].toSorted();
}

function tablesOf(text: string | undefined): TomlTable[] {
  if (text === undefined) return [];
  try {
    return tomlTables(text);
  } catch {
    return [];
  }
}
