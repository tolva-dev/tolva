import {
  archiveDiff,
  checksumFinding,
  failure,
  fetchedArchives,
  fetchJson,
  installTimeFinding,
  sha256,
  untar,
  untarGz,
  type DependencyUpdate,
  type UpstreamFacts,
  type UpstreamFinding,
  type UpstreamTools,
} from '@tolva/plugin';

/** `GET https://hex.pm/api/packages/<name>/releases/<version>`, the fields read. */
export interface HexRelease {
  version: string;
  /** The SHA-256 of the whole tarball, as mix.lock's outer checksum. */
  checksum?: string;
  retirement?: { reason?: string; message?: string | null } | null;
  meta?: { build_tools?: string[]; elixir?: string | null };
}

const nativeBuilds = /^(Makefile|CMakeLists\.txt|native\/[^/]+\/Cargo\.toml)$/;

/** Both releases' hex.pm metadata and the diff of their tarballs' contents, checked against their checksums. */
export async function hexUpstream(
  { name, from, to }: DependencyUpdate,
  tools: UpstreamTools,
): Promise<UpstreamFacts> {
  try {
    const [before, after] = await Promise.all([from, to].map((v) => releaseOf(name, v, tools)));
    if (!before || !after) throw new Error('missing release');
    const archives = await fetchedArchives(tools, {
      from: tarball(name, from),
      to: tarball(name, to),
    });
    const { diff, added } = archiveDiff(archives, contents);
    const findings = [
      ...checksumFindings(name, [before, after], [archives.from, archives.to]),
      ...nativeFindings(name, added),
    ];
    return { diff, notes: releaseNotes(before, after), findings };
  } catch (error) {
    return { diff: failure('hex.pm lookup', error), notes: [], findings: [] };
  }
}

/** The package files of a Hex tarball: its `contents.tar.gz`, beside the metadata. */
function contents(tarballBytes: Uint8Array): Map<string, Uint8Array> {
  const inner = untar(tarballBytes).get('contents.tar.gz');
  if (!inner) throw new Error('no contents.tar.gz in the Hex tarball');
  return untarGz(inner);
}

function releaseOf(name: string, version: string, tools: UpstreamTools) {
  const url = `https://hex.pm/api/packages/${encodeURIComponent(name)}/releases/${encodeURIComponent(version)}`;
  return fetchJson<HexRelease>(tools, url);
}

function tarball(name: string, version: string): string {
  return `https://repo.hex.pm/tarballs/${encodeURIComponent(name)}-${encodeURIComponent(version)}.tar`;
}

function releaseNotes(before: HexRelease, after: HexRelease): string[] {
  const tools = (release: HexRelease) => release.meta?.build_tools ?? [];
  const addedTools = tools(after).filter((tool) => !tools(before).includes(tool));
  const elixir = (release: HexRelease) => release.meta?.elixir ?? 'unset';
  return [
    ...(after.retirement
      ? [`the new version is retired: ${after.retirement.reason ?? 'no reason given'}`]
      : []),
    ...(addedTools.length > 0 ? [`builds with: ${addedTools.join(', ')}`] : []),
    ...(elixir(after) !== elixir(before)
      ? [`Elixir requirement: ${elixir(before)} -> ${elixir(after)}`]
      : []),
  ];
}

function checksumFindings(
  name: string,
  releases: HexRelease[],
  archives: Uint8Array[],
): UpstreamFinding[] {
  return releases.flatMap((release, index) => {
    const archive = archives[index];
    if (!release.checksum || !archive || sha256(archive) === release.checksum.toLowerCase())
      return [];
    return [checksumFinding(name, `${name}-${release.version}.tar`, release.checksum)];
  });
}

function nativeFindings(name: string, added: string[]): UpstreamFinding[] {
  const path = added.find((each) => nativeBuilds.test(each));
  if (!path) return [];
  return [
    installTimeFinding(
      name,
      path,
      'Adds a native build',
      'Mix runs a native build (make, CMake, or a Rustler crate) when the dependency compiles, running their build scripts with the rights of whoever builds the repository. Confirm it is expected.',
    ),
  ];
}
