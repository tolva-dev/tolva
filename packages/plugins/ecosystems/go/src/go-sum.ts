import type { FileSystem, Locked, LockfileSpec } from '@tolva/plugin';
import { goModRequirements } from './go-mod.ts';

/**
 * go.sum: Go builds with one version of each module, the highest the module graph requires, so a
 * module's older checksums are no duplicates and only its highest version counts as locked. Every
 * module go.mod requires, unless replaced, needs its `/go.mod` checksum, or Go refuses to build.
 */
export const goSum: LockfileSpec = {
  path: 'go.sum',
  packageManager: 'gomod',
  parse: goSumPackages,
  expected: async (fs) => ((await requirementsOf(fs)).length > 0 ? ['go.sum'] : []),
  unlocked: async (text, fs) => {
    const sums = new Set(checksums(text).map(({ name, version }) => `${name} ${version}`));
    return (await requirementsOf(fs))
      .filter(({ name, version }) => !sums.has(`${name} ${version}/go.mod`))
      .map(({ name }) => name);
  },
};

/** The highest version of each module go.sum has the content checksum of. */
export function goSumPackages(text: string): Locked[] {
  const modules = checksums(text).filter(({ version }) => !version.endsWith('/go.mod'));
  const byName = Map.groupBy(modules, ({ name }) => name);
  return [...byName.values()].flatMap((versions) => {
    const highest = versions.reduce((top, each) =>
      compareGo(each.version, top.version) > 0 ? each : top,
    );
    return [highest];
  });
}

function checksums(text: string): Locked[] {
  return text.split('\n').flatMap((line) => {
    const [name, version, hash] = line.trim().split(/\s+/);
    return name && version && hash ? [{ name, version }] : [];
  });
}

async function requirementsOf(fs: FileSystem): Promise<Locked[]> {
  return goModRequirements((await fs.read('go.mod')) ?? '');
}

/** Semantic version order of two Go module versions, as `v1.2.3` and `v0.0.0-2024…-abc`. */
export function compareGo(a: string, b: string): number {
  const [coreA = '', preA] = a.replace(/^v/, '').split(/-(.*)/s);
  const [coreB = '', preB] = b.replace(/^v/, '').split(/-(.*)/s);
  const numbers = (core: string) => core.split('+')[0]?.split('.').map(Number) ?? [];
  const [na, nb] = [numbers(coreA), numbers(coreB)];
  const byCore = [0, 1, 2].map((i) => (na[i] ?? 0) - (nb[i] ?? 0)).find((diff) => diff !== 0);
  if (byCore !== undefined) return byCore;
  if (preA === undefined || preB === undefined)
    return preA === preB ? 0 : preA === undefined ? 1 : -1;
  return preA.localeCompare(preB);
}
