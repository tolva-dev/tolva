import {
  checksumFinding,
  failure,
  sha256,
  treeDiff,
  type DependencyUpdate,
  type UpstreamFacts,
  type UpstreamFinding,
  type UpstreamTools,
} from '@tolva/plugin';
import { recipeSources, type Source } from './conan-recipes.ts';
import { unpackerFor } from './source-archives.ts';

/**
 * The diff of both versions' upstream source archives as ConanCenter's recipe lists them, each
 * checked against the recipe's SHA-256; the recipe's own code is not run.
 */
export async function conanUpstream(
  { name, from, to }: DependencyUpdate,
  tools: UpstreamTools,
): Promise<UpstreamFacts> {
  try {
    const { sources, notes } = await recipeSources(name, [from, to], tools);
    const [before, after] = sources;
    const unpack = [unpackerFor(before.url), unpackerFor(after.url)] as const;
    if (!unpack[0] || !unpack[1])
      return {
        diff: `source archive format not read: ${before.url}, ${after.url}`,
        notes,
        findings: [],
      };
    const archives = await Promise.all([tools.fetch(before.url), tools.fetch(after.url)]);
    const findings = [
      digestFinding(name, before, archives[0]),
      digestFinding(name, after, archives[1]),
    ];
    return {
      diff: treeDiff(unpack[0](archives[0]), unpack[1](archives[1])),
      notes,
      findings: findings.flat(),
    };
  } catch (error) {
    return { diff: failure('ConanCenter lookup', error), notes: [], findings: [] };
  }
}

function digestFinding(name: string, source: Source, archive: Uint8Array): UpstreamFinding[] {
  if (!source.sha256 || sha256(archive) === source.sha256.toLowerCase()) return [];
  return [checksumFinding(name, source.url.split('/').at(-1) ?? source.url, source.sha256)];
}
