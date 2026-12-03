import type { DeclaredPackages, Locked } from '@tolva/plugin';

/** The importers of a pnpm-lock.yaml (v6 to v9): each dependency with its locked version. */
export function pnpmDeclared(text: string): DeclaredPackages {
  const entries = importerEntries(text);
  const linked = (entry: Locked) => /^(link|file|workspace):/.test(entry.version);
  return {
    direct: unique(entries.filter((entry) => !linked(entry))),
    workspace: [...new Set(entries.filter(linked).map((entry) => entry.name))].toSorted(),
  };
}

/** The dependencies of the root and workspace entries of a package-lock.json v2 or v3. */
export function npmDeclared(text: string): DeclaredPackages {
  const packages = (JSON.parse(text) as { packages?: Record<string, NpmEntry> }).packages ?? {};
  const own = Object.entries(packages).filter(([path]) => !path.includes('node_modules/'));
  const declared = own.flatMap(([path, entry]) =>
    sections.flatMap((section) =>
      Object.keys(entry[section] ?? {}).map((name) => ({ path, name })),
    ),
  );
  const resolved = declared.map(({ path, name }) => ({
    name,
    entry: lockedAt(packages, path, name),
  }));
  return {
    direct: unique(
      resolved.flatMap(({ name, entry }) =>
        entry?.version && !entry.link ? [{ name, version: entry.version }] : [],
      ),
    ),
    workspace: [...new Set(resolved.filter(({ entry }) => entry?.link).map(({ name }) => name))],
  };
}

interface NpmEntry {
  version?: string;
  link?: boolean;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}

const sections = ['dependencies', 'devDependencies', 'optionalDependencies'] as const;

/** Where npm installs `name` for the package at `path`: beside it, else at the root. */
function lockedAt(packages: Record<string, NpmEntry>, path: string, name: string) {
  const nested = path ? packages[`${path}/node_modules/${name}`] : undefined;
  return nested ?? packages[`node_modules/${name}`];
}

function importerEntries(text: string): Locked[] {
  const state = { importers: false, section: false, name: '' };
  return text.split('\n').flatMap((line) => {
    if (/^\S/.test(line)) state.importers = line.startsWith('importers:');
    if (!state.importers) return [];
    if (/^ {4}\S/.test(line)) state.section = /^ {4}(dev|optional)?[dD]ependencies:/.test(line);
    if (state.section && /^ {6}\S/.test(line)) state.name = unquote(line.trim().slice(0, -1));
    const version = /^ {8}version: (.+)$/.exec(line)?.[1];
    return state.section && version ? [{ name: state.name, version: plain(version) }] : [];
  });
}

/** The version without pnpm's peer suffix, as `7.4.2` of `7.4.2(@types/node@24.0.0)`. */
function plain(version: string): string {
  return unquote(version.trim()).split('(')[0] ?? '';
}

function unquote(text: string): string {
  return text.replaceAll("'", '').replaceAll('"', '');
}

export function unique(entries: Locked[]): Locked[] {
  const keys = new Set(entries.map((entry) => `${entry.name}@${entry.version}`));
  return [...keys].toSorted().map((key) => {
    const at = key.lastIndexOf('@');
    return { name: key.slice(0, at), version: key.slice(at + 1) };
  });
}
