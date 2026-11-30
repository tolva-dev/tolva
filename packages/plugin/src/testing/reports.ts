import type { ArtifactSource } from '../contract.ts';
import type { ReportArtifact, ReportShapes, ReportSource } from '../reports.ts';

export type ReportRecords = { [Artifact in ReportArtifact]?: ReportShapes[Artifact][] };

/** Parsed reports as a format would return them, with their artifacts present for `requires`. */
export function reportsOf(records: ReportRecords): {
  artifacts: ArtifactSource;
  reports: ReportSource;
} {
  const present = (name: string): name is ReportArtifact => name in records;
  return {
    artifacts: { get: async (name) => (present(name) ? new Map() : undefined) },
    reports: { read: async (artifact) => records[artifact] ?? [] },
  };
}
