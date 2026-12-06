import {
  detectFacts,
  resolvePackages,
  runCheck,
  type ArtifactSource,
  type Aspect,
  type FileSystem,
  type HistoryEntry,
  type Module,
  type ToolSource,
  type Weight,
} from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import { reportsIn } from '../../../runtime/reports.ts';

export interface MeasureOptions {
  modules: Module[];
  context: CommandContext;
  history: ReadonlyMap<string, readonly number[]>;
  records?: readonly HistoryEntry[];
  /** History for package series only, where providers see no `records` (verify). */
  packageRecords?: readonly HistoryEntry[];
  weights: Partial<Record<Aspect, Weight>>;
  artifacts?: ArtifactSource;
  select?: string[];
  /** Runs the tools modules require at the measured tree (`toolSource`). */
  tools: ToolSource;
}

export async function measure(fs: FileSystem, options: MeasureOptions) {
  const {
    modules,
    context,
    history,
    records = [],
    packageRecords,
    weights,
    artifacts,
    select = [],
    tools,
  } = options;
  const { ecosystems, bots, ci, reports: formats } = await loadRegistry(context);
  const facts = await detectFacts(fs, { ecosystems, ci });
  const config = context.config.repo?.modules;
  const packages = await resolvePackages(fs, ecosystems, context.config.repo?.packages);
  const reports = artifacts && { artifacts, reports: reportsIn(artifacts, formats) };
  const optional = {
    ...(config && { config }),
    ...(packageRecords && { packageRecords }),
    ...reports,
    tools,
  };
  return runCheck({
    modules,
    fs,
    facts,
    ecosystems,
    bots,
    select,
    history,
    records,
    weights,
    packages,
    ...optional,
  });
}
