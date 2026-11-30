import {
  detectFacts,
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
  weights: Partial<Record<Aspect, Weight>>;
  artifacts?: ArtifactSource;
  select?: string[];
  /** Runs the tools modules require at the measured tree; such modules are skipped without it. */
  tools?: ToolSource;
}

export async function measure(fs: FileSystem, options: MeasureOptions) {
  const { modules, context, history, records = [], weights, artifacts, select = [] } = options;
  const { tools } = options;
  const { ecosystems, bots, ci, reports: formats } = await loadRegistry(context);
  const facts = await detectFacts(fs, { ecosystems, ci });
  const config = context.config.repo?.modules;
  const reports = artifacts && { artifacts, reports: reportsIn(artifacts, formats) };
  const optional = { ...(config && { config }), ...reports, ...(tools && { tools }) };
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
    ...optional,
  });
}
