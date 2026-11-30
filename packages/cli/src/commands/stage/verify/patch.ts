import {
  reportArtifacts,
  type ArtifactSource,
  type DiffFile,
  type FileSystem,
  type PatchCoverageOutcome,
} from '@tolva/core';
import type { Registry } from '../../../runtime/registry.ts';
import { reportsIn } from '../../../runtime/reports.ts';
import { patchCoverage } from './patch-coverage.ts';

/** The CI artifacts of the head and the loaded report formats that parse them. */
export interface Reports {
  artifacts: ArtifactSource;
  formats: Registry['reports'];
}

export async function patchOutcome(
  files: DiffFile[],
  { artifacts, formats }: Reports,
  headFs: FileSystem,
  threshold: number | undefined,
): Promise<PatchCoverageOutcome | undefined> {
  if (!(await artifacts.get(reportArtifacts.coverage))) return undefined;
  const records = await reportsIn(artifacts, formats).read(reportArtifacts.coverage);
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
