import {
  outputOf,
  signalOf,
  type Ecosystem,
  type Locked,
  type LockfileSpec,
  type Module,
  type PackageManagerCommands,
  type Plugin,
  type Provider,
  type Rule,
} from '@tolva/core';

export interface Lockfile {
  path: string;
  packages: Locked[];
}

export const lockfiles: Provider<Lockfile[]> = {
  id: 'lockfiles',
  async run({ fs, ecosystems }) {
    const parsers = parseable(ecosystems);
    const texts = await Promise.all(parsers.map(({ path }) => fs.read(path)));
    return parsers.flatMap(({ path, parse }, index) => {
      const text = texts[index];
      if (text === undefined) return [];
      try {
        return [{ path, packages: parse(text) }];
      } catch {
        return [];
      }
    });
  },
};

export const duplicateVersions: Rule = {
  id: 'lockfile/duplicate-versions',
  summary: 'Packages locked at several versions within one compatible range',
  aspect: 'performance-efficiency',
  severity: 'low',
  uses: [lockfiles.id],
  detect: (input) =>
    outputOf(input, lockfiles).flatMap((lockfile) => {
      const dedupe = commandsFor(input.ecosystems, lockfile.path)?.dedupe;
      return duplicatesIn(lockfile.packages).map(({ name, versions }) =>
        signalOf(duplicateVersions, 'lockfile', {
          target: { kind: 'package', id: name },
          location: { path: lockfile.path, startLine: 1 },
          message: `${name} is locked at ${versions.join(', ')}`,
          value: { name, versions },
          key: [lockfile.path, name, compatible(versions[0] ?? '')],
          fixable: dedupe ? 'deterministic' : 'none',
        }),
      );
    }),
  fix: async (signal, { ecosystems = [] }) => {
    const { name, versions } = signal.value;
    const dedupe = commandsFor(ecosystems, signal.location?.path ?? '')?.dedupe;
    if (!dedupe || typeof name !== 'string' || !Array.isArray(versions)) return [];
    return dedupe({ name, versions: versions.map(String) });
  },
};

export const lockfile: Module = {
  id: 'lockfile',
  summary: 'Lockfiles: duplicate versions a dedupe would merge',
  appliesTo: (facts, ecosystems) =>
    parseable(ecosystems ?? []).some((spec) => facts.packageManagers.includes(spec.packageManager)),
  providers: [lockfiles],
  rules: [duplicateVersions],
};

/** The ecosystems' lockfiles that come with a parser. */
function parseable(ecosystems: readonly Ecosystem[]): Required<LockfileSpec>[] {
  return ecosystems
    .flatMap((ecosystem) => ecosystem.lockfiles ?? [])
    .flatMap((spec) => (spec.parse ? [{ ...spec, parse: spec.parse }] : []));
}

/** The commands of the package manager that writes the lockfile at `path`. */
function commandsFor(
  ecosystems: readonly Ecosystem[],
  path: string,
): PackageManagerCommands | undefined {
  const spec = ecosystems
    .flatMap((each) => each.lockfiles ?? [])
    .find((each) => each.path === path);
  return ecosystems
    .flatMap((each) => each.commands ?? [])
    .find((each) => each.packageManager === spec?.packageManager);
}

function duplicatesIn(packages: Locked[]) {
  const groups = Map.groupBy(packages, (pkg) => `${pkg.name}\u0000${compatible(pkg.version)}`);
  return [...groups.values()]
    .map((group) => ({
      name: group[0]?.name ?? '',
      versions: [...new Set(group.map((pkg) => pkg.version))].toSorted(),
    }))
    .filter((group) => group.versions.length > 1);
}

/** The semver range a dedupe can merge within: the major, or major.minor below 1.0. */
function compatible(version: string): string {
  const [major = '', minor = ''] = version.split('.');
  return major === '0' ? `0.${minor}` : major;
}

export const plugin: Plugin = { name: '@tolva/plugin-checks-lockfile', modules: [lockfile] };

export default plugin;
