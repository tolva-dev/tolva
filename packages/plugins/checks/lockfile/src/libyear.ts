import { outputIfRan, type Ecosystem, type Locked, type Provider, type Rule } from '@tolva/core';
import { libyearOf, type PackageReleaseLookup, type ReleaseHistorySource } from '@tolva/plugin';
import { readLockfiles, type Lockfile } from './lockfiles.ts';

/** Years the direct dependencies lag behind their latest releases; none when unknown. */
export interface PackageAges {
  libyear?: number;
}

const concurrency = 8;

/**
 * libyear over the direct dependencies of every lockfile whose registry tolva can date: the
 * registry lookups go through the runner's cache, and a lookup that finds no dates fails the
 * provider with why, so the value is missing rather than partial.
 */
export const packageAges: Provider<PackageAges> = {
  id: 'package-ages',
  requires: { registries: true },
  run: async ({ fs, ecosystems, tools }) => {
    const datable = datableOf(await readLockfiles(fs, ecosystems), ecosystems);
    if (!tools.releases || datable.length === 0) return {};
    const years = await lookupAll(datable, tools.releases);
    const failed = years.filter((each) => each === null).length;
    if (failed > 0) throw new Error(undatedReason(failed, years.length));
    const known = years.filter((each): each is number => each !== undefined);
    return { libyear: Math.round(100 * known.reduce((sum, each) => sum + each, 0)) / 100 };
  },
};

function undatedReason(failed: number, all: number): string {
  return `no release dates for ${failed} of ${all} direct dependencies (offline without a cached copy, a registry error, or the run's registry lookup budget ran out)`;
}

export const libyear: Rule = {
  id: 'deps/libyear',
  summary:
    'Years the locked direct dependencies lag behind their latest releases, summed (libyear, raw value)',
  aspect: 'maintainability',
  severity: 'low',
  uses: [packageAges.id],
  detect: () => [],
  metric: {
    direction: 'down',
    unit: 'years',
    informational: true,
    value: (input) => outputIfRan(input, packageAges)?.libyear,
  },
};

interface Datable {
  source: ReleaseHistorySource;
  locked: Locked;
}

/** The direct packages of the lockfiles a registry dates, each once per registry. */
function datableOf(found: Lockfile[], ecosystems: readonly Ecosystem[]): Datable[] {
  const sources = ecosystems.flatMap((ecosystem) => ecosystem.releaseHistories ?? []);
  const all = found.flatMap((lockfile) => {
    const source = sources.find((each) => each.packageManagers.includes(lockfile.packageManager));
    return source ? (lockfile.declared?.direct ?? []).map((locked) => ({ source, locked })) : [];
  });
  const key = ({ source, locked }: Datable) =>
    `${source.registry} ${locked.name} ${locked.version}`;
  return [...new Map(all.map((each) => [key(each), each])).values()];
}

/** Each package's libyear: undefined when it has no dates, null when the lookup failed. */
async function lookupAll(datable: Datable[], lookup: PackageReleaseLookup) {
  const batches = Array.from({ length: Math.ceil(datable.length / concurrency) }, (_, index) =>
    datable.slice(index * concurrency, (index + 1) * concurrency),
  );
  return batches.reduce<Promise<(number | undefined | null)[]>>(
    async (done, batch) => [...(await done), ...(await Promise.all(batch.map(yearsOf(lookup))))],
    Promise.resolve([]),
  );
}

function yearsOf(lookup: PackageReleaseLookup) {
  return async ({ source, locked }: Datable) => {
    const releases = await lookup(source, locked.name);
    return releases ? libyearOf(releases, locked.version) : null;
  };
}
