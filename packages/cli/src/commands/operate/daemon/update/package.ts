import type { PackageReleaseLookup, ReleaseHistorySource } from '@tolva/core';
import { compareVersions } from '@tolva/runtime/storage/pinned.ts';
import type { Exec } from './exec.ts';
import type { FindUpdate } from './update.ts';

/** The installed package the daemon runs from. */
export interface InstalledPackage {
  name: string;
  version: string;
}

/**
 * An update of the installed package: a registry that can install it names a later stable
 * release, which its install command puts in place of this one.
 */
export function packageUpdate(
  installed: InstalledPackage,
  sources: {
    registries: readonly ReleaseHistorySource[];
    lookup: PackageReleaseLookup;
    exec: Exec;
    home: string;
  },
): FindUpdate {
  return async () => {
    const installers = sources.registries.filter((registry) => registry.install);
    const found = await Promise.all(
      installers.map(async (registry) => ({
        registry,
        latest: (await sources.lookup(registry, installed.name))?.latest,
      })),
    );
    const newer = found.find(
      ({ latest }) => latest && compareVersions(latest, installed.version) > 0,
    );
    if (!newer?.latest) return undefined;
    const argv = newer.registry.install?.(installed.name, newer.latest) ?? [];
    const [file = '', ...args] = argv;
    return {
      ...{ from: installed.version, to: newer.latest },
      apply: async () => void (await sources.exec(file, args, sources.home)),
    };
  };
}
