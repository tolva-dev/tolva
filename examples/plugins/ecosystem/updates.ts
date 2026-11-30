// The dependency review's reader for pub: which packages a diff bumps, and what changed upstream.
import {
  failure,
  fetchJson,
  pairedUpdates,
  type DependencyUpdate,
  type DependencyUpdateReader,
  type UpstreamFacts,
  type UpstreamTools,
} from '@tolva/plugin';

interface PubPackage {
  versions: { version: string; published: string }[];
}

const dependencyLine = /^([\w-]+): \^?(\d[^\s]*)$/;
const notPackages = new Set(['sdk', 'flutter', 'version']);

export const pubUpdates: DependencyUpdateReader = {
  ecosystem: 'pub',
  name: 'pub',
  read: (file) =>
    file.path.endsWith('pubspec.yaml')
      ? pairedUpdates(file, dependencyLine, 'pub', (name) => notPackages.has(name))
      : [],
  references: (name) => [`package:${name}/`],
  ignore: ['pubspec.yaml', 'pubspec.lock'],
  upstream: (update, tools) =>
    publishedDates(update, tools).catch((error: unknown) => ({
      diff: '',
      notes: [failure('pub.dev lookup', error)],
      findings: [],
    })),
};

async function publishedDates(
  update: DependencyUpdate,
  tools: UpstreamTools,
): Promise<UpstreamFacts> {
  const url = `https://pub.dev/api/packages/${encodeURIComponent(update.name)}`;
  const { versions } = await fetchJson<PubPackage>(tools, url);
  const dates = [update.from, update.to].map(
    (version) => versions.find((entry) => entry.version === version)?.published ?? 'unknown',
  );
  return {
    diff: '',
    notes: [`${update.name} ${update.from} published ${dates[0]}, ${update.to} ${dates[1]}`],
    findings: [],
  };
}
