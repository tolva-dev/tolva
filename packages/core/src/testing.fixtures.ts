import { staticArtifacts, type ArtifactSource } from './contracts/artifacts.ts';
import type { Module } from './contracts/module.ts';
import type {
  Ecosystem,
  ReportArtifact,
  ReportShapes,
  ReportSource,
  UpdateBot,
} from './contracts/plugin.ts';
import { memoryFs } from './contracts/fs.fixtures.ts';
import type { RepoFacts } from './facts/facts.ts';
import { runCheck } from './signals/check.ts';
import type { Signal } from './signals/signal.ts';

/** Test doubles for plugin packages, exported as `@tolva/core/testing`. */
export { memoryFs };
export { zipOf } from '@tolva/plugin/testing';

export const noFacts: RepoFacts = { languages: [], packageManagers: [], testRunners: [], ci: [] };

/** Signals of one module over in-memory files, with these ecosystems and update bots registered. */
export async function signalsOf(
  module: Module,
  files: Record<string, string>,
  facts: Partial<RepoFacts> = {},
  ecosystems: readonly Ecosystem[] = [],
  bots: readonly UpdateBot[] = [],
): Promise<Signal[]> {
  const report = await runCheck({
    modules: [module],
    fs: memoryFs(files),
    facts: { ...noFacts, ...facts },
    ecosystems,
    bots,
  });
  return report.aspects.flatMap((aspect) =>
    aspect.indicators.flatMap((indicator) => indicator.signals),
  ) as Signal[];
}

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
