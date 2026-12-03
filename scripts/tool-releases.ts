import type { ReleaseFetch, ReleaseRegistry, ToolReleases } from '../packages/plugin/src/index.ts';

export type Fetch = ReleaseFetch;

export interface ReleaseOptions {
  fetch?: Fetch;
  env?: Record<string, string | undefined>;
}

/** The latest stable release the named registry lists, without a leading `v`. */
export async function latestRelease(
  releases: ToolReleases,
  registries: readonly ReleaseRegistry[],
  options: ReleaseOptions = {},
): Promise<string> {
  const registry = registries.find((each) => each.id === releases.registry);
  if (!registry) throw new Error(`no plugin contributes the release registry ${releases.registry}`);
  const lookup = { fetch: options.fetch ?? fetch, env: options.env ?? {} };
  return registry.latest(releases.name, lookup);
}
