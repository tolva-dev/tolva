import {
  changedPaths,
  failure,
  treeDiff,
  type DependencyUpdate,
  type UpstreamFacts,
  type UpstreamTools,
} from '@tolva/plugin';
import { artifactNotes, artifactTree, processorFindings } from './artifact.ts';

const repositories = [
  { name: 'Maven Central', url: 'https://repo1.maven.org/maven2' },
  { name: "Google's Maven repository", url: 'https://dl.google.com/dl/android/maven2' },
];
const searched = new Intl.ListFormat('en').format(repositories.map(({ name }) => name));

export type Repository = (typeof repositories)[number];

/** Maven Central, where sbt resolves cross-built Scala artifacts. */
export const mavenCentral: Repository = repositories[0] as Repository;

/** Both versions' pom and jar listing (classes by name only) from the first repository that has them. */
export async function centralUpstream(
  { name, from, to }: DependencyUpdate,
  tools: UpstreamTools,
): Promise<UpstreamFacts> {
  try {
    const { repository, poms } = await locate(name, [from, to], tools);
    const jar = (version: string) =>
      tools.fetch(fileUrl(repository, name, version, 'jar')).catch(() => undefined);
    const jars = await Promise.all([from, to].map(jar));
    const [before, after] = [0, 1].map((side) => artifactTree(poms[side], jars[side]));
    const trees = { before: before ?? new Map(), after: after ?? new Map() };
    return {
      diff: treeDiff(trees.before, trees.after),
      notes: artifactNotes(repository.name, poms, jars),
      findings: processorFindings(name, changedPaths(trees.before, trees.after).added),
    };
  } catch (error) {
    return { diff: failure('Maven repository lookup', error), notes: [], findings: [] };
  }
}

async function locate(
  name: string,
  versions: string[],
  tools: UpstreamTools,
  [repository, ...rest]: Repository[] = repositories,
): Promise<{ repository: Repository; poms: Uint8Array[] }> {
  if (!repository) throw new Error(`no pom of both versions in ${searched}`);
  try {
    const poms = await Promise.all(
      versions.map((version) => tools.fetch(fileUrl(repository, name, version, 'pom'))),
    );
    return { repository, poms };
  } catch {
    return locate(name, versions, tools, rest);
  }
}

/** A file of an artifact version in a Maven repository, `name` as `group:artifact`. */
export function fileUrl(repository: Repository, name: string, version: string, extension: string) {
  const [group = '', artifact = ''] = name.split(':').map(encodeURIComponent);
  const file = `${artifact}-${encodeURIComponent(version)}.${extension}`;
  return `${repository.url}/${group.replaceAll('.', '/')}/${artifact}/${encodeURIComponent(version)}/${file}`;
}
