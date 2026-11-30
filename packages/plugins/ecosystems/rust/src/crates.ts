import {
  failure,
  fetchJson,
  installTimeFinding,
  publishedDiff,
  untarGz,
  withoutTopDirectory,
  type DependencyUpdate,
  type UpstreamFacts,
  type UpstreamTools,
} from '@tolva/plugin';

export interface CrateVersion {
  version: { num: string; yanked: boolean; rust_version?: string | null; crate_size?: number };
}

/** The crates.io metadata of both versions and the diff of their `.crate` archives. */
export async function cratesUpstream(
  { name, from, to }: DependencyUpdate,
  tools: UpstreamTools,
): Promise<UpstreamFacts> {
  const [before, after] = await Promise.all(
    [from, to].map((version) => versionOf(name, version, tools)),
  );
  const notes = versionNotes(before, after);
  try {
    const crates = { from: crateUrl(name, from), to: crateUrl(name, to) };
    const { diff, added, changed } = await publishedDiff(tools, crates, (crate) =>
      withoutTopDirectory(untarGz(crate)),
    );
    const build = changed.includes('build.rs') ? ['build.rs changes; it runs at build time'] : [];
    const findings = added.includes('build.rs') ? [buildScriptFinding(name)] : [];
    return { diff, notes: [...notes, ...build], findings };
  } catch (error) {
    return { diff: failure('crate download', error), notes, findings: [] };
  }
}

function versionOf(name: string, version: string, tools: UpstreamTools) {
  const url = `https://crates.io/api/v1/crates/${encodeURIComponent(name)}/${encodeURIComponent(version)}`;
  return fetchJson<CrateVersion>(tools, url).catch(() => undefined);
}

function crateUrl(name: string, version: string): string {
  const crate = encodeURIComponent(name);
  return `https://static.crates.io/crates/${crate}/${crate}-${encodeURIComponent(version)}.crate`;
}

function versionNotes(before?: CrateVersion, after?: CrateVersion): string[] {
  if (!after) return ['crates.io version lookup failed'];
  const from = before?.version.rust_version;
  const to = after.version.rust_version;
  return [
    ...(after.version.yanked ? ['the new version is yanked'] : []),
    ...(to && to !== from ? [`minimum Rust version: ${from ?? 'unset'} -> ${to}`] : []),
  ];
}

function buildScriptFinding(name: string) {
  return installTimeFinding(
    name,
    'build.rs',
    'Adds a build script',
    'Cargo compiles and runs build.rs on every machine that builds the crate, with the rights of whoever builds it. A new build script is a common supply-chain vector; confirm it is expected.',
  );
}
