import { outputOf, type Module, type Provider, type Rule } from '@tolva/core';
import { signalOf } from '../shared/signal.ts';
import { cargoPackages, npmPackages, pnpmPackages, yarnPackages, type Locked } from './parse.ts';

const parsers: [string, (text: string) => Locked[]][] = [
  ['pnpm-lock.yaml', pnpmPackages],
  ['package-lock.json', npmPackages],
  ['yarn.lock', yarnPackages],
  ['Cargo.lock', cargoPackages],
];

export interface Lockfile {
  path: string;
  packages: Locked[];
}

export const lockfiles: Provider<Lockfile[]> = {
  id: 'lockfiles',
  async run({ fs }) {
    const texts = await Promise.all(parsers.map(([path]) => fs.read(path)));
    return parsers.flatMap(([path, parse], index) => {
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
    outputOf(input, lockfiles).flatMap((lockfile) =>
      duplicatesIn(lockfile.packages).map(({ name, versions }) =>
        signalOf(duplicateVersions, 'lockfile', {
          target: { kind: 'package', id: name },
          location: { path: lockfile.path, startLine: 1 },
          message: `${name} is locked at ${versions.join(', ')}`,
          value: { name, versions },
          key: [lockfile.path, name, compatible(versions[0] ?? '')],
          fixable: 'none',
        }),
      ),
    ),
};

export const lockfile: Module = {
  id: 'lockfile',
  summary: 'Lockfiles: duplicate versions a dedupe would merge',
  appliesTo: (facts) =>
    facts.packageManagers.some((manager) => ['pnpm', 'npm', 'yarn', 'cargo'].includes(manager)),
  providers: [lockfiles],
  rules: [duplicateVersions],
};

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
