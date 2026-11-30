import {
  failure,
  fetchJson,
  installTimeFinding,
  publishedDiff,
  unzip,
  withoutTopDirectory,
  type DependencyUpdate,
  type UpstreamFacts,
  type UpstreamFinding,
  type UpstreamTools,
} from '@tolva/plugin';

/** One version in Packagist's p2 metadata, after expanding the minified list. */
export interface PackagistVersion {
  version?: string;
  type?: string;
  dist?: { type: string; url: string } | null;
  require?: Record<string, string>;
}

/** `GET https://repo.packagist.org/p2/<vendor>/<package>.json`: versions newest first, minified. */
export interface PackagistMetadata {
  packages: Record<string, Record<string, unknown>[]>;
}

/** Both versions' Packagist metadata and the diff of their zip dists. */
export async function packagistUpstream(
  { name, from, to }: DependencyUpdate,
  tools: UpstreamTools,
): Promise<UpstreamFacts> {
  try {
    const versions = expandVersions((await metadataOf(name, tools)).packages[name] ?? []);
    const before = versionIn(versions, from);
    const after = versionIn(versions, to);
    const diff = await distDiff(before, after, tools);
    const findings = pluginFindings(name, before, after);
    return { diff, notes: versionNotes(before, after), findings };
  } catch (error) {
    return { diff: failure('Packagist lookup', error), notes: [], findings: [] };
  }
}

/** Composer's minified metadata: each version lists only what differs from the one before it. */
export function expandVersions(minified: Record<string, unknown>[]): PackagistVersion[] {
  return minified.reduce<Record<string, unknown>[]>(
    (versions, entry) => [...versions, merged(versions.at(-1) ?? {}, entry)],
    [],
  );
}

function merged(previous: Record<string, unknown>, entry: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries({ ...previous, ...entry }).filter(([, value]) => value !== '__unset'),
  );
}

function metadataOf(name: string, tools: UpstreamTools): Promise<PackagistMetadata> {
  const path = name.split('/').map(encodeURIComponent).join('/');
  return fetchJson<PackagistMetadata>(tools, `https://repo.packagist.org/p2/${path}.json`);
}

function versionIn(versions: PackagistVersion[], version: string): PackagistVersion {
  const found = versions.find((each) => each.version === version);
  if (!found) throw new Error(`no version ${version} on Packagist`);
  return found;
}

async function distDiff(before: PackagistVersion, after: PackagistVersion, tools: UpstreamTools) {
  const urls = { from: before.dist?.url, to: after.dist?.url };
  if (![before, after].every((version) => version.dist?.type === 'zip') || !urls.from || !urls.to)
    return 'no zip dist for both versions';
  const unpack = (archive: Uint8Array) => withoutTopDirectory(unzip(archive));
  return publishedDiff(tools, { from: urls.from, to: urls.to }, unpack).then(
    ({ diff }) => diff,
    (error: unknown) => failure('dist download', error),
  );
}

function versionNotes(before: PackagistVersion, after: PackagistVersion): string[] {
  const packages = (version: PackagistVersion) =>
    Object.keys(version.require ?? {}).filter((name) => name.includes('/'));
  const added = packages(after).filter((name) => !packages(before).includes(name));
  return added.length > 0 ? [`adds dependencies: ${added.join(', ')}`] : [];
}

function pluginFindings(
  name: string,
  before: PackagistVersion,
  after: PackagistVersion,
): UpstreamFinding[] {
  if (after.type !== 'composer-plugin' || before.type === 'composer-plugin') return [];
  return [
    installTimeFinding(
      name,
      'composer.json',
      'Becomes a Composer plugin',
      'Composer loads plugin code and runs it during every install and update of the repository unless --no-plugins is given. A package turning into a plugin is a supply-chain vector; confirm it is expected.',
    ),
  ];
}
