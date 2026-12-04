import {
  failure,
  installTimeFinding,
  treeDiff,
  untarGz,
  withoutTopDirectory,
  type DependencyUpdate,
  type UpstreamFacts,
  type UpstreamFinding,
  type UpstreamTools,
} from '@tolva/plugin';

/** The diff of both versions' GitHub tag archives (`1.2.0` or `v1.2.0`), unpacked and never built. */
export async function githubTagsUpstream(
  { name, from, to }: DependencyUpdate,
  tools: UpstreamTools,
): Promise<UpstreamFacts> {
  const slug = /^github\.com\/([^/]+\/[^/]+)$/.exec(name)?.[1];
  if (!slug)
    return { diff: 'only packages hosted on GitHub are compared', notes: [], findings: [] };
  try {
    const unpack = async (tag: string) =>
      withoutTopDirectory(untarGz(await tagArchive(slug, tag, tools)));
    const [before, after] = await Promise.all([unpack(from), unpack(to)]);
    return {
      diff: treeDiff(before, after),
      notes: [],
      findings: manifestFindings(name, before, after),
    };
  } catch (error) {
    return { diff: failure('tag archive download', error), notes: [], findings: [] };
  }
}

function tagArchive(slug: string, version: string, tools: UpstreamTools): Promise<Uint8Array> {
  const url = (tag: string) =>
    `https://github.com/${slug}/archive/refs/tags/${encodeURIComponent(tag)}.tar.gz`;
  return tools.fetch(url(version)).catch(() => tools.fetch(url(`v${version}`)));
}

const buildTimeTargets = [
  {
    marker: '.plugin(',
    title: 'Adds a package plugin',
    what: 'SwiftPM runs package plugins while it builds the packages that use them',
  },
  {
    marker: '.binaryTarget(',
    title: 'Adds a binary target',
    what: 'A binary target links a prebuilt artifact whose source the diff cannot show',
  },
];

function manifestFindings(
  name: string,
  before: Map<string, Uint8Array>,
  after: Map<string, Uint8Array>,
): UpstreamFinding[] {
  const manifest = (files: Map<string, Uint8Array>) =>
    new TextDecoder().decode(files.get('Package.swift'));
  const [old, current] = [manifest(before), manifest(after)];
  return buildTimeTargets
    .filter(({ marker }) => current.includes(marker) && !old.includes(marker))
    .map(({ title, what }) =>
      installTimeFinding(
        name,
        'Package.swift',
        title,
        `${what}, with the rights of whoever builds the repository. Confirm it is expected.`,
      ),
    );
}
