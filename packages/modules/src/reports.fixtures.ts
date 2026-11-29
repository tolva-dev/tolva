import {
  staticArtifacts,
  type ArtifactSource,
  type ReportArtifact,
  type ReportShapes,
  type ReportSource,
} from '@tolva/core';

export type ReportRecords = { [Artifact in ReportArtifact]?: ReportShapes[Artifact][] };

/** Parsed reports as a format would return them, with their artifacts present for `requires`. */
export function reportsOf(records: ReportRecords): {
  artifacts: ArtifactSource;
  reports: ReportSource;
} {
  const names = Object.keys(records).map((name) => [name, {}]);
  return {
    artifacts: staticArtifacts(Object.fromEntries(names)),
    reports: { read: async (artifact) => records[artifact] ?? [] },
  };
}
