import { staticArtifacts, type ArtifactSource } from './contracts/artifacts.ts';
import type { Module } from './contracts/module.ts';
import type {
  Ecosystem,
  ReportArtifact,
  ReportShapes,
  ReportSource,
  ToolSource,
  UpdateBot,
} from './contracts/plugin.ts';
import { memoryFs } from './contracts/fs.fixtures.ts';
import type { RepoFacts } from './facts/facts.ts';
import { runCheck } from './signals/check.ts';
import { withModuleRules } from './signals/module-rules.ts';
import type { Signal } from './signals/signal.ts';

/** Test doubles for plugin packages, exported as `@tolva/core/testing`. */
export { memoryFs };
export { zipOf } from '@tolva/plugin/testing';

export const noFacts: RepoFacts = { languages: [], packageManagers: [], testRunners: [], ci: [] };

/**
 * Signals of one module over in-memory files, with these ecosystems and update bots registered and
 * the ecosystems' rules for the module joined to it.
 */
export async function signalsOf(
  module: Module,
  files: Record<string, string>,
  facts: Partial<RepoFacts> = {},
  ecosystems: readonly Ecosystem[] = [],
  bots: readonly UpdateBot[] = [],
): Promise<Signal[]> {
  const report = await runCheck({
    modules: withModuleRules([module], ecosystems),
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

/** What a fake tool prints, as stdout alone or with the files it writes under `{output}`. */
export type FakeToolOutput = string | { stdout?: string; files?: Record<string, string> };

/** A tool source that prints the given output per tool name; a tool not listed is missing. */
export function toolsOf(outputs: Record<string, FakeToolOutput>): ToolSource {
  return {
    missing: async (tool) =>
      tool.name in outputs ? undefined : `${tool.name} ${tool.version} is not installed`,
    run: async (tool) => toolOutput(outputs[tool.name] ?? ''),
  };
}

function toolOutput(output: FakeToolOutput) {
  const { stdout = '', files = {} } = typeof output === 'string' ? { stdout: output } : output;
  return { exitCode: 0, stdout, files: new Map(Object.entries(files)) };
}
