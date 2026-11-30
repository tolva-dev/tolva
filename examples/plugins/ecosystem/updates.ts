// The dependency review's reader for Gleam's Hex packages: which packages a diff bumps, and what
// changed upstream.
import {
  failure,
  fetchJson,
  pairedUpdates,
  type DependencyUpdate,
  type DependencyUpdateReader,
  type UpstreamFacts,
  type UpstreamTools,
} from '@tolva/plugin';

interface HexPackage {
  releases: { version: string; inserted_at: string }[];
}

const dependencyLine = /^(\w+) = ">?=? ?(\d[^\s"]*)/;
const notPackages = new Set(['gleam', 'version']);

export const hexUpdates: DependencyUpdateReader = {
  ecosystem: 'hex',
  name: 'Hex',
  read: (file) =>
    file.path.endsWith('gleam.toml')
      ? pairedUpdates(file, dependencyLine, 'hex', (name) => notPackages.has(name))
      : [],
  references: (name) => [`import ${name}`],
  ignore: ['gleam.toml', 'manifest.toml'],
  upstream: (update, tools) =>
    publishedDates(update, tools).catch((error: unknown) => ({
      diff: '',
      notes: [failure('hex.pm lookup', error)],
      findings: [],
    })),
};

async function publishedDates(
  update: DependencyUpdate,
  tools: UpstreamTools,
): Promise<UpstreamFacts> {
  const url = `https://hex.pm/api/packages/${encodeURIComponent(update.name)}`;
  const { releases } = await fetchJson<HexPackage>(tools, url);
  const dates = [update.from, update.to].map(
    (version) => releases.find((entry) => entry.version === version)?.inserted_at ?? 'unknown',
  );
  return {
    diff: '',
    notes: [`${update.name} ${update.from} published ${dates[0]}, ${update.to} ${dates[1]}`],
    findings: [],
  };
}
