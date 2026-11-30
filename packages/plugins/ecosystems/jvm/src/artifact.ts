import { installTimeFinding, unzip, type UpstreamFinding } from '@tolva/plugin';

const processorService = 'META-INF/services/javax.annotation.processing.Processor';
const dependencyBlock = /<dependency>([\s\S]*?)<\/dependency>/g;
const notDependencies = /<(dependencyManagement|build|profiles)>[\s\S]*?<\/\1>/g;

/**
 * What is compared of one version: its pom, the jar's entries that are not classes, and a listing of
 * every jar entry. Classes are listed by name only; nothing is decompiled.
 */
export function artifactTree(pom?: Uint8Array, jar?: Uint8Array): Map<string, Uint8Array> {
  const entries = jar ? unzip(jar) : new Map<string, Uint8Array>();
  const listing = [...entries.keys()].sort().join('\n');
  const resources = [...entries].filter(([path]) => !path.endsWith('.class'));
  return new Map([
    ...(pom ? [['pom.xml', pom] as const] : []),
    ...(jar ? [['jar-listing.txt', new TextEncoder().encode(`${listing}\n`)] as const] : []),
    ...resources.map(([path, data]) => [`jar/${path}`, data] as const),
  ]);
}

/** Where the artifact came from, a missing jar, and dependencies the new pom adds. */
export function artifactNotes(
  repository: string,
  poms: Uint8Array[],
  jars: (Uint8Array | undefined)[],
): string[] {
  const [before = [], after = []] = poms.map((pom) => dependencies(new TextDecoder().decode(pom)));
  const added = after.filter((name) => !before.includes(name));
  return [
    `compared poms from ${repository}`,
    ...(jars.every(Boolean) ? [] : ['no jar of both versions to compare']),
    ...(added.length > 0 ? [`adds dependencies: ${added.join(', ')}`] : []),
  ];
}

/** A finding for a new annotation processor, which javac runs on every compile. */
export function processorFindings(name: string, added: string[]): UpstreamFinding[] {
  if (!added.includes(`jar/${processorService}`)) return [];
  return [
    installTimeFinding(
      name,
      processorService,
      'Adds an annotation processor',
      'javac discovers annotation processors on the classpath and runs them during every compile of a project that depends on the artifact. A new processor is code that runs at build time; confirm it is expected.',
    ),
  ];
}

function dependencies(pom: string): string[] {
  return [...pom.replace(notDependencies, '').matchAll(dependencyBlock)]
    .map((match) => match[1] ?? '')
    .filter((block) => !/<scope>(test|provided)<\/scope>/.test(block))
    .map((block) => `${tag(block, 'groupId')}:${tag(block, 'artifactId')}`);
}

function tag(block: string, name: string): string {
  return new RegExp(`<${name}>([^<]+)</${name}>`).exec(block)?.[1] ?? '';
}
