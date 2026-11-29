import {
  reportArtifacts,
  type ArtifactSource,
  type DiffFile,
  type FileSystem,
  type PatchCoverageOutcome,
} from '@tolva/core';
import { reportsIn } from '../../../runtime/reports.ts';
import { patchCoverage } from './patch-coverage.ts';

export async function patchOutcome(
  files: DiffFile[],
  artifacts: ArtifactSource,
  headFs: FileSystem,
  threshold: number | undefined,
): Promise<PatchCoverageOutcome | undefined> {
  if (!(await artifacts.get(reportArtifacts.coverage))) return undefined;
  const records = await reportsIn(artifacts).read(reportArtifacts.coverage);
  const measured = patchCoverage(files, records, new Set(await headFs.glob('**/*')));
  const limit = threshold ?? null;
  const status =
    measured.percent === null || limit === null
      ? 'unknown'
      : measured.percent >= limit
        ? 'pass'
        : 'fail';
  return { ...measured, threshold: limit, status };
}
