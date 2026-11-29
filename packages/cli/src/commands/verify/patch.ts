import type { ArtifactSource, DiffFile, FileSystem, PatchCoverageOutcome } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { coverageArtifact, patchCoverage } from '@tolva/modules';

export function forgeArtifacts(forge: Forge, sha: string): ArtifactSource {
  const cache = new Map<string, Promise<Map<string, string> | undefined>>();
  return {
    get: (name) => {
      if (!cache.has(name))
        cache.set(
          name,
          forge.artifact(sha, name).catch(() => undefined),
        );
      return cache.get(name) as Promise<Map<string, string> | undefined>;
    },
  };
}

export async function patchOutcome(
  files: DiffFile[],
  artifacts: ArtifactSource,
  headFs: FileSystem,
  threshold: number | undefined,
): Promise<PatchCoverageOutcome | undefined> {
  const coverage = await artifacts.get(coverageArtifact);
  if (!coverage) return undefined;
  const measured = patchCoverage(files, coverage, new Set(await headFs.glob('**/*')));
  const limit = threshold ?? null;
  const status =
    measured.percent === null || limit === null
      ? 'unknown'
      : measured.percent >= limit
        ? 'pass'
        : 'fail';
  return { ...measured, threshold: limit, status };
}
