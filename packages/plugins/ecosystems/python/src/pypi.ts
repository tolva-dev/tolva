import {
  failure,
  fetchJson,
  installTimeFinding,
  type DependencyUpdate,
  type PublishedDiff,
  type UpstreamFacts,
  type UpstreamTools,
} from '@tolva/plugin';
import { distributionPair, unpackDistribution, type Distribution } from './distributions.ts';

export interface PypiRelease {
  info: {
    project_urls?: Record<string, string> | null;
    requires_dist?: string[] | null;
    yanked?: boolean;
    yanked_reason?: string | null;
  };
  urls: Distribution[];
}

const changelogKeys = /change|release|history|news/i;

/** The PyPI release info of both versions and the diff of one distribution kind both publish. */
export async function pypiUpstream(
  { name, from, to }: DependencyUpdate,
  tools: UpstreamTools,
): Promise<UpstreamFacts> {
  try {
    const [before, after] = await Promise.all(
      [from, to].map((version) => releaseOf(name, version, tools)),
    );
    if (!before || !after) throw new Error('missing release');
    const files = await filesDiff(name, before, after, tools);
    return { ...files, notes: [...releaseNotes(before, after), ...files.notes] };
  } catch (error) {
    return { diff: failure('PyPI release lookup', error), notes: [], findings: [] };
  }
}

function releaseOf(name: string, version: string, tools: UpstreamTools): Promise<PypiRelease> {
  const path = [name, version].map(encodeURIComponent).join('/');
  return fetchJson<PypiRelease>(tools, `https://pypi.org/pypi/${path}/json`);
}

async function filesDiff(
  name: string,
  before: PypiRelease,
  after: PypiRelease,
  tools: UpstreamTools,
) {
  const pair = distributionPair(before.urls, after.urls);
  if (!pair) return { diff: 'no distribution kind both versions publish', notes: [], findings: [] };
  try {
    return archiveFacts(name, pair.kind, await unpackDistribution(pair, tools));
  } catch (error) {
    return { diff: failure('download', error), notes: [], findings: [] };
  }
}

function archiveFacts(name: string, kind: string, { diff, added, changed }: PublishedDiff) {
  const startup = [...added, ...changed].filter((path) => /^[^/]+\.pth$/.test(path));
  const setup = changed.includes('setup.py')
    ? ['setup.py changes; it runs when installing from source']
    : [];
  return {
    diff,
    notes: [`compared ${kind} distributions`, ...setup],
    findings: startup.map((path) => pthFinding(name, path)),
  };
}

function releaseNotes(before: PypiRelease, after: PypiRelease): string[] {
  const changelog = Object.entries(after.info.project_urls ?? {}).find(([key]) =>
    changelogKeys.test(key),
  );
  const added = requirements(after).filter(
    (requirement) => !requirements(before).includes(requirement),
  );
  return [
    ...(changelog ? [`changelog: ${changelog[1]}`] : []),
    ...(added.length > 0 ? [`adds dependencies: ${added.join(', ')}`] : []),
    ...(after.info.yanked
      ? [`the new version is yanked: ${after.info.yanked_reason ?? 'no reason given'}`]
      : []),
  ];
}

function requirements(release: PypiRelease): string[] {
  return (release.info.requires_dist ?? [])
    .filter((requirement) => !requirement.includes('extra =='))
    .map(
      (requirement) => /^[A-Za-z0-9][\w.-]*/.exec(requirement)?.[0].toLowerCase() ?? requirement,
    );
}

function pthFinding(name: string, path: string) {
  return installTimeFinding(
    name,
    path,
    `Adds or changes ${path}`,
    'Python runs import lines in .pth files at every interpreter start once the package is installed, so this code runs without being imported. It is a known supply-chain persistence vector; confirm it is expected.',
  );
}
