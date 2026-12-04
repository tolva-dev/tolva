import {
  blobUpdates,
  failure,
  type ChangedLines,
  type DependencyUpdate,
  type DependencyUpdateReader,
  type UpstreamFacts,
  type UpstreamTools,
} from '@tolva/plugin';
import { centralUpstream, fileUrl, mavenCentral } from './central.ts';
import { sbtEntries } from './sbt-entries.ts';

const buildFile = /(^|\/)([^/]+\.sbt|project\/[^/]+\.scala)$/;
const scalaSuffixes = ['_3', '_2.13', '_2.12'];

/**
 * Libraries and plugins bumped in sbt build files, compared from the poms and jars on Maven
 * Central; a cross-built library is looked up for Scala 3, then 2.13, then 2.12.
 */
export const sbtUpdates: DependencyUpdateReader = {
  ecosystem: 'sbt',
  name: 'sbt',
  read: (file) => (buildFile.test(file.path) ? buildUpdates(file) : []),
  references: (name) => [`import ${name.split(':')[0] ?? name}.`],
  ignore: ['**/*.sbt', 'project/*.scala'],
  upstream: sbtUpstream,
};

function buildUpdates(file: ChangedLines): DependencyUpdate[] {
  const hunks = { ...file, base: file.removed.join('\n'), head: file.added.join('\n') };
  return blobUpdates(file, 'sbt', sbtEntries) ?? blobUpdates(hunks, 'sbt', sbtEntries) ?? [];
}

async function sbtUpstream(update: DependencyUpdate, tools: UpstreamTools): Promise<UpstreamFacts> {
  if (!update.name.includes('::')) return centralUpstream(update, tools);
  const name = await crossBuilt(update, tools);
  if (!name) {
    const diff = failure(
      'Maven Central lookup',
      new Error(`no ${update.to} for ${scalaSuffixes.join(', ')}`),
    );
    return { diff, notes: [], findings: [] };
  }
  const facts = await centralUpstream({ ...update, name }, tools);
  return { ...facts, notes: [`compared as ${name}`, ...facts.notes] };
}

/** The first Scala binary version whose artifact Maven Central has at the new version. */
async function crossBuilt({ name, to }: DependencyUpdate, tools: UpstreamTools) {
  const candidates = scalaSuffixes.map((suffix) => `${name.replace('::', ':')}${suffix}`);
  const found = await Promise.all(
    candidates.map((each) =>
      tools.fetch(fileUrl(mavenCentral, each, to, 'pom')).then(
        () => true,
        () => false,
      ),
    ),
  );
  return candidates.find((_, index) => found[index]);
}
