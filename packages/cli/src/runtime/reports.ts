import { reportSource, type ArtifactSource, type ReportSource } from '@tolva/core';
import type { Registry } from './registry.ts';

/** CI contract artifacts parsed by the loaded registry's report formats. */
export function reportsIn(artifacts: ArtifactSource, formats: Registry['reports']): ReportSource {
  return reportSource(artifacts, formats);
}
