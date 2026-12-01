import type { ToolLauncher, ToolReleases, ToolRequirement } from './tools.ts';

export type ReleaseFetch = (
  url: string,
  init?: { headers: Record<string, string> },
) => Promise<Response>;

/** Where new versions of tools are published: a package registry or a forge's releases. */
export interface ReleaseRegistry {
  /** What `ToolReleases.registry` names it by, such as `npm`. */
  id: string;
  /** The launcher that fetches its packages, so a tool it launches needs no `releases`. */
  launcher?: ToolLauncher;
  /** The latest stable version of `name`, without a leading `v`; throws when the lookup fails. */
  latest(name: string, lookup: ReleaseLookup): Promise<string>;
}

export interface ReleaseLookup {
  fetch: ReleaseFetch;
  env: Record<string, string | undefined>;
}

/** A registry answering one JSON document per package, with the version at a fixed place. */
export interface JsonReleaseSource {
  id: string;
  url(name: string): string;
  version(body: unknown): unknown;
  headers?(env: Record<string, string | undefined>): Record<string, string>;
}

/** Where a tool's releases are listed: its own `releases`, or the registry of its launcher. */
export function releasesOf(
  tool: ToolRequirement,
  registries: readonly ReleaseRegistry[],
): ToolReleases | undefined {
  if (tool.releases) return tool.releases;
  const registry = registries.find((each) => each.launcher === tool.launcher);
  return registry && { registry: registry.id, name: tool.package ?? tool.name };
}

/** The latest version a JSON registry lists for `name`. */
export async function latestJsonRelease(
  source: JsonReleaseSource,
  name: string,
  { fetch, env }: ReleaseLookup,
): Promise<string> {
  const headers = { ...releaseHeaders, ...source.headers?.(env) };
  const response = await fetch(source.url(name), { headers });
  if (!response.ok) throw new Error(`${source.id} ${name}: HTTP ${response.status}`);
  const version = source.version(await response.json());
  if (typeof version !== 'string' || version === '')
    throw new Error(`${source.id} ${name}: no version in the response`);
  return version.replace(/^v/, '');
}

/** A registry from a JSON source. */
export function jsonReleaseRegistry(
  source: JsonReleaseSource,
  launcher?: ToolLauncher,
): ReleaseRegistry {
  return {
    id: source.id,
    ...(launcher && { launcher }),
    latest: (name, lookup) => latestJsonRelease(source, name, lookup),
  };
}

/** One member of a JSON object, or undefined when the value is not an object. */
export function jsonField(body: unknown, key: string): unknown {
  return typeof body === 'object' && body !== null
    ? (body as Record<string, unknown>)[key]
    : undefined;
}

const releaseHeaders = { accept: 'application/json', 'user-agent': 'tolva-tool-pins' };
