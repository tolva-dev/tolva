import {
  failure,
  type DependencyUpdate,
  type DependencyUpdateReader,
  type UpstreamFacts,
  type UpstreamTools,
} from '@tolva/plugin';
import { imageDiff, imageNotes } from './compare.ts';
import { composeFile, composeImageUpdates } from './compose-lines.ts';
import { baseImageUpdates } from './from-lines.ts';
import { manifestRef, repositoryOf } from './image.ts';
import { imageFacts, registryHeaders } from './registry.ts';

const dockerfile = /(^|\/)(Dockerfile(\.[^/]+)?|[^/]+\.[Dd]ockerfile)$/;

/** Base images bumped in Dockerfile `FROM` lines and compose `image:` lines, compared through the registry HTTP API. */
export const dockerUpdates: DependencyUpdateReader = {
  ecosystem: 'docker',
  name: 'Docker images',
  read: (file) => {
    if (dockerfile.test(file.path)) return baseImageUpdates(file);
    return composeFile.test(file.path) ? composeImageUpdates(file) : [];
  },
  references: imageReferences,
  upstream: registryUpstream,
};

/** Where an image is used: Dockerfile `FROM`, compose `image:`, and workflow `container:`. */
export function imageReferences(name: string): string[] {
  const keys = ['image: ', 'container: '].flatMap((key) => [key, `${key}"`, `${key}'`]);
  return ['FROM ', ...keys].flatMap((prefix) => [`${prefix}${name}:`, `${prefix}${name}@`]);
}

/** Both versions' image manifests and configs, never the layers, as a config diff and notes. */
export async function registryUpstream(
  { name, from, to }: DependencyUpdate,
  tools: UpstreamTools,
): Promise<UpstreamFacts> {
  const repository = repositoryOf(name);
  try {
    const headers = await registryHeaders(tools, repository);
    const facts = (version: string) => imageFacts(tools, repository, headers, manifestRef(version));
    const [before, after] = await Promise.all([facts(from), facts(to)]);
    return { diff: imageDiff(before, after), notes: imageNotes(before, after), findings: [] };
  } catch (error) {
    return { diff: failure(`${repository.registry} lookup`, error), notes: [], findings: [] };
  }
}
