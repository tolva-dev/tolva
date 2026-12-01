import { tomlItems, tomlTables, type IgnoreFile, type TomlTable } from '@tolva/plugin';

const lists = ['ignore', 'extend-ignore', 'exclude', 'extend-exclude'];
const perFile = ['per-file-ignores', 'extend-per-file-ignores'];

/**
 * ruff's configuration: the rules its `ignore` lists turn off, the paths `exclude` leaves out,
 * and each glob and rule of `per-file-ignores`; in pyproject.toml only the `tool.ruff` tables.
 */
export const ruffIgnores: IgnoreFile = {
  tool: 'ruff',
  paths: ['**/pyproject.toml', '**/ruff.toml', '**/.ruff.toml'],
  entries: (content, path) =>
    tomlTables(content)
      .map((table) => ({ ...table, header: ruffHeader(table.header, path) }))
      .filter((table): table is TomlTable => table.header !== undefined)
      .flatMap(entriesOf),
};

function ruffHeader(header: string, path: string): string | undefined {
  if (!path.endsWith('pyproject.toml')) return header;
  if (header === 'tool.ruff') return '';
  return header.startsWith('tool.ruff.') ? header.slice('tool.ruff.'.length) : undefined;
}

function entriesOf({ header, values }: TomlTable): string[] {
  const section = header.replace(/^lint\.?/, '');
  if (perFile.includes(section))
    return [...values].flatMap(([glob, raw]) =>
      tomlItems(raw).map((code) => `${section}: ${glob} ${code}`),
    );
  if (section !== '') return [];
  return lists.flatMap((key) => tomlItems(values.get(key) ?? '').map((item) => `${key}: ${item}`));
}
