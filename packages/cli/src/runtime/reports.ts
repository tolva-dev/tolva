import { reportSource, type ArtifactSource, type ReportSource } from '@tolva/core';
import { builtins } from './builtins/index.ts';
import type { Registry } from './registry.ts';

/** CI contract artifacts parsed by the registered report formats, built-in ones by default. */
export function reportsIn(
  artifacts: ArtifactSource,
  formats: Registry['reports'] = builtins.reports,
): ReportSource {
  return reportSource(artifacts, formats);
}
