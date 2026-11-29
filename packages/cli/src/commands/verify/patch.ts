import type { ArtifactSource, DiffFile, FileSystem, PatchCoverageOutcome } from '@tolva/core';
import { coverageArtifact, patchCoverage } from '@tolva/modules';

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
