import type { ToolReleases } from '../packages/plugin/src/index.ts';

export type Fetch = (url: string, init?: { headers: Record<string, string> }) => Promise<Response>;

/** The latest stable release a registry lists, without a leading `v`. */
export async function latestRelease(
  releases: ToolReleases,
  options: { fetch?: Fetch; token?: string } = {},
): Promise<string> {
  const lookup = lookups[releases.registry];
  const response = await (options.fetch ?? fetch)(lookup.url(releases.name), {
    headers: headersFor(releases, options.token),
  });
  if (!response.ok)
    throw new Error(`${releases.registry} ${releases.name}: HTTP ${response.status}`);
  const version = lookup.version(await response.json());
  if (typeof version !== 'string' || version === '')
    throw new Error(`${releases.registry} ${releases.name}: no version in the response`);
  return version.replace(/^v/, '');
}

interface Lookup {
  url(name: string): string;
  version(body: unknown): unknown;
}

const lookups: Record<ToolReleases['registry'], Lookup> = {
  github: {
    url: (name) => `https://api.github.com/repos/${name}/releases/latest`,
    version: (body) => field(body, 'tag_name'),
  },
  npm: {
    url: (name) => `https://registry.npmjs.org/${name}/latest`,
    version: (body) => field(body, 'version'),
  },
  pypi: {
    url: (name) => `https://pypi.org/pypi/${name}/json`,
    version: (body) => field(field(body, 'info'), 'version'),
  },
  crates: {
    url: (name) => `https://crates.io/api/v1/crates/${name}`,
    version: (body) => field(field(body, 'crate'), 'max_stable_version'),
  },
};

function field(body: unknown, key: string): unknown {
  return typeof body === 'object' && body !== null
    ? (body as Record<string, unknown>)[key]
    : undefined;
}

/** crates.io refuses requests without a user agent; GitHub allows more requests with a token. */
function headersFor(releases: ToolReleases, token: string | undefined): Record<string, string> {
  const agent = { 'user-agent': 'tolva-tool-pins (https://github.com/tolva-dev/tolva)' };
  const auth = releases.registry === 'github' && token ? { authorization: `Bearer ${token}` } : {};
  return { accept: 'application/json', ...agent, ...auth };
}
