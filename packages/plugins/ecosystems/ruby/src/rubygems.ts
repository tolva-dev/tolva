import {
  archiveUrls,
  failure,
  fetchJson,
  installTimeFinding,
  publishedDiff,
  registryNotes,
  untar,
  untarGz,
  type DependencyUpdate,
  type UpstreamFacts,
  type UpstreamTools,
} from '@tolva/plugin';

export interface GemVersion {
  changelog_uri?: string | null;
  dependencies?: { runtime?: { name: string }[] };
}

const nativeExtension = /^ext\/.*extconf\.rb$/;

/** The RubyGems metadata of both versions and the diff of the files inside their `.gem` archives. */
export async function rubygemsUpstream(
  update: DependencyUpdate,
  tools: UpstreamTools,
): Promise<UpstreamFacts> {
  const notes = await registryNotes(update, tools, versionOf, versionNotes);
  try {
    const { diff, added } = await publishedDiff(tools, archiveUrls(update, gemUrl), gemFiles);
    const findings = added
      .filter((path) => nativeExtension.test(path))
      .map((path) => extensionFinding(update.name, path));
    return { diff, notes, findings };
  } catch (error) {
    return { diff: failure('gem download', error), notes, findings: [] };
  }
}

/** The packaged files of a `.gem`: the `data.tar.gz` inside its outer tar. */
export function gemFiles(gem: Uint8Array): Map<string, Uint8Array> {
  const data = untar(gem).get('data.tar.gz');
  if (!data) throw new Error('no data.tar.gz in the gem');
  return untarGz(data);
}

function versionOf(name: string, version: string, tools: UpstreamTools) {
  const path = `${encodeURIComponent(name)}/versions/${encodeURIComponent(version)}`;
  return fetchJson<GemVersion>(tools, `https://rubygems.org/api/v2/rubygems/${path}.json`).catch(
    () => undefined,
  );
}

function gemUrl(name: string, version: string): string {
  return `https://rubygems.org/downloads/${encodeURIComponent(name)}-${encodeURIComponent(version)}.gem`;
}

function versionNotes(before?: GemVersion, after?: GemVersion): string[] {
  if (!after) return ['RubyGems version lookup failed'];
  const runtime = (gem?: GemVersion) =>
    (gem?.dependencies?.runtime ?? []).map((dependency) => dependency.name);
  const added = runtime(after).filter((dependency) => !runtime(before).includes(dependency));
  return [
    ...(after.changelog_uri ? [`changelog: ${after.changelog_uri}`] : []),
    ...(added.length > 0 ? [`adds dependencies: ${added.join(', ')}`] : []),
  ];
}

function extensionFinding(name: string, path: string) {
  return installTimeFinding(
    name,
    path,
    'Adds a native extension',
    'RubyGems runs extconf.rb and compiles the extension when the gem is installed, with the rights of whoever installs it. A new extension is a common supply-chain vector; confirm it is expected.',
  );
}
