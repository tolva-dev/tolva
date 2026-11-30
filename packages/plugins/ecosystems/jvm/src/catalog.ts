import type { Entry } from '@tolva/plugin';

const header = /^\[([\w.-]+)\]/;
const assignment = /^([\w.-]+)\s*=\s*(.+)$/;
const quoted = /^"([^"]+)"/;
const richVersion = /\b(?:strictly|require|prefer)\s*=\s*"([^"]+)"/;
const coordinate = /^"([\w.-]+:[\w.-]+):([^":]+)"/;

/**
 * The `[libraries]` of a Gradle version catalog as `group:artifact` entries, their `version.ref`
 * resolved from `[versions]`. Plugins and libraries without a version are left out.
 */
export function catalogEntries(text: string): Entry[] {
  const tables = catalogTables(text);
  const versions = new Map(
    tables.versions.flatMap(([key, value]) => {
      const version = quoted.exec(value)?.[1] ?? richVersion.exec(value)?.[1];
      return version ? [[key, version] as const] : [];
    }),
  );
  return tables.libraries.flatMap(([, value]) => library(value, versions));
}

function catalogTables(text: string): Record<'versions' | 'libraries', [string, string][]> {
  const state = {
    table: '',
    versions: [] as [string, string][],
    libraries: [] as [string, string][],
  };
  text.split('\n').forEach((raw) => {
    const line = raw.trim();
    state.table = header.exec(line)?.[1] ?? state.table;
    const match = assignment.exec(line);
    if (match && (state.table === 'versions' || state.table === 'libraries'))
      state[state.table].push([match[1] ?? '', match[2] ?? '']);
  });
  return state;
}

function library(value: string, versions: Map<string, string>): Entry[] {
  const pinned = coordinate.exec(value);
  if (pinned?.[1] && pinned[2]) return [[pinned[1], pinned[2]]];
  const module = field(value, 'module') ?? groupAndName(value);
  const ref = field(value, 'version.ref');
  const version = ref ? versions.get(ref) : field(value, 'version');
  return module && version ? [[module, version]] : [];
}

function groupAndName(value: string): string | undefined {
  const group = field(value, 'group');
  const name = field(value, 'name');
  return group && name ? `${group}:${name}` : undefined;
}

function field(value: string, key: string): string | undefined {
  const escaped = key.replace('.', '\\.');
  return new RegExp(`(?:^|[{,\\s])${escaped}\\s*=\\s*"([^"]+)"`).exec(value)?.[1];
}
