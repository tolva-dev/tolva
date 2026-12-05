import type { CiWorkflow, Ecosystem, PackageReleaseLookup } from '@tolva/core';
import type { PublishedVersion } from './pins.ts';

interface Registries {
  ecosystems: readonly Ecosystem[];
  releases?: PackageReleaseLookup;
}

/**
 * The latest version of the package the workflow says a reference is published as, read through
 * the release history of an ecosystem that knows its registry.
 */
export function publishedVersion(workflow: CiWorkflow, registries: Registries): PublishedVersion {
  const { ecosystems, releases } = registries;
  const sources = ecosystems.flatMap((ecosystem) => ecosystem.releaseHistories ?? []);
  return async (reference) => {
    const found = workflow.packages?.[reference];
    const source = found && sources.find((each) => each.registry === found.registry);
    if (!found || !source || !releases) return undefined;
    return (await releases(source, found.name))?.latest;
  };
}
