import {
  archiveDiff,
  checksumFinding,
  failure,
  fetchedArchives,
  fetchJson,
  installTimeFinding,
  sha256,
  untarGz,
  type DependencyUpdate,
  type UpstreamFacts,
  type UpstreamFinding,
  type UpstreamTools,
} from '@tolva/plugin';

/** `GET https://pub.dev/api/packages/<name>/versions/<version>`, the fields read. */
export interface PubVersion {
  version: string;
  archive_url: string;
  archive_sha256?: string;
  retracted?: boolean;
  pubspec: { environment?: Record<string, string>; dependencies?: Record<string, unknown> };
}

const buildHook = 'hook/build.dart';

/** Both versions' pub.dev metadata and the diff of their archives, checked against their digests. */
export async function pubUpstream(
  { name, from, to }: DependencyUpdate,
  tools: UpstreamTools,
): Promise<UpstreamFacts> {
  try {
    const [before, after] = await Promise.all([from, to].map((v) => versionOf(name, v, tools)));
    if (!before || !after) throw new Error('missing version');
    const archives = await fetchedArchives(tools, {
      from: before.archive_url,
      to: after.archive_url,
    });
    const { diff, added } = archiveDiff(archives, untarGz);
    const findings = [
      ...digestFindings(name, [before, after], [archives.from, archives.to]),
      ...hookFindings(name, added),
    ];
    return { diff, notes: versionNotes(before, after), findings };
  } catch (error) {
    return { diff: failure('pub.dev lookup', error), notes: [], findings: [] };
  }
}

function versionOf(name: string, version: string, tools: UpstreamTools) {
  const url = `https://pub.dev/api/packages/${encodeURIComponent(name)}/versions/${encodeURIComponent(version)}`;
  return fetchJson<PubVersion>(tools, url);
}

function versionNotes(before: PubVersion, after: PubVersion): string[] {
  const sdk = (version: PubVersion) => version.pubspec.environment?.sdk;
  const dependencies = (version: PubVersion) => Object.keys(version.pubspec.dependencies ?? {});
  const added = dependencies(after).filter((each) => !dependencies(before).includes(each));
  return [
    ...(after.retracted ? ['the new version is retracted'] : []),
    ...(sdk(after) !== sdk(before)
      ? [`Dart SDK constraint: ${sdk(before) ?? 'unset'} -> ${sdk(after) ?? 'unset'}`]
      : []),
    ...(added.length > 0 ? [`adds dependencies: ${added.join(', ')}`] : []),
  ];
}

function digestFindings(
  name: string,
  versions: PubVersion[],
  archives: Uint8Array[],
): UpstreamFinding[] {
  return versions.flatMap((version, index) => {
    const listed = version.archive_sha256;
    const archive = archives[index];
    if (!listed || !archive || sha256(archive) === listed) return [];
    return [checksumFinding(name, `${name}-${version.version}.tar.gz`, listed)];
  });
}

function hookFindings(name: string, added: string[]): UpstreamFinding[] {
  if (!added.includes(buildHook)) return [];
  return [
    installTimeFinding(
      name,
      buildHook,
      'Adds a build hook',
      'The Dart and Flutter tools run hook/build.dart of every dependency when they build the app, with the rights of whoever builds it. A new build hook is a supply-chain vector; confirm it is expected.',
    ),
  ];
}
