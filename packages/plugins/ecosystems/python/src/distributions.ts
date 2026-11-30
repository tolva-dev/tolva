import {
  publishedDiff,
  untarGz,
  unzip,
  withoutTopDirectory,
  type UpstreamTools,
} from '@tolva/plugin';

/** One file of a PyPI release, as its JSON API lists it. */
export interface Distribution {
  filename: string;
  packagetype: string;
  size: number;
  url: string;
}

export interface DistributionPair {
  kind: string;
  from: Distribution;
  to: Distribution;
}

const maxSize = 32 * 1024 * 1024;
const kinds: { kind: string; matches: (file: Distribution) => boolean }[] = [
  { kind: 'pure wheel', matches: (file) => /-none-any\.whl$/.test(file.filename) },
  {
    kind: 'sdist',
    matches: (file) => /\.(tar\.gz|zip)$/.test(file.filename) && file.packagetype === 'sdist',
  },
  { kind: 'wheel', matches: (file) => file.filename.endsWith('.whl') },
];

/** The first distribution kind both releases publish within the size limit: a pure wheel, an sdist, or any wheel. */
export function distributionPair(
  before: Distribution[],
  after: Distribution[],
): DistributionPair | undefined {
  const small = (files: Distribution[]) => files.filter((file) => file.size <= maxSize);
  return kinds
    .map(({ kind, matches }) => ({
      kind,
      from: small(before).find(matches),
      to: small(after).find(matches),
    }))
    .find((pair): pair is DistributionPair => !!pair.from && !!pair.to);
}

/** Downloads and diffs the pair; the version in wheel metadata folders is dropped so they line up. */
export function unpackDistribution(
  { kind, from, to }: DistributionPair,
  tools: Pick<UpstreamTools, 'fetch'>,
) {
  const sdist = kind === 'sdist';
  const sdistFiles = from.filename.endsWith('.zip') ? unzip : untarGz;
  return publishedDiff(tools, { from: from.url, to: to.url }, (archive) =>
    sdist ? withoutTopDirectory(sdistFiles(archive)) : withoutMetadataVersion(unzip(archive)),
  );
}

function withoutMetadataVersion(files: Map<string, Uint8Array>): Map<string, Uint8Array> {
  return new Map(
    [...files].map(([path, data]) => [
      path.replace(/^([^/]+?)-[^/-]+\.(dist-info|data)\//, '$1.$2/'),
      data,
    ]),
  );
}
