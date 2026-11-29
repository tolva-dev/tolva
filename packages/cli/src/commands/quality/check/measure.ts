import {
  detectFacts,
  runCheck,
  type ArtifactSource,
  type Aspect,
  type FileSystem,
  type HistoryEntry,
  type Module,
  type Weight,
} from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import { builtins } from '../../../runtime/builtins/index.ts';
import { reportsIn } from '../../../runtime/reports.ts';

export interface MeasureOptions {
  modules: Module[];
  context: CommandContext;
  history: ReadonlyMap<string, readonly number[]>;
  records?: readonly HistoryEntry[];
  weights: Partial<Record<Aspect, Weight>>;
  artifacts?: ArtifactSource;
  select?: string[];
}

export async function measure(fs: FileSystem, options: MeasureOptions) {
  const { modules, context, history, records = [], weights, artifacts, select = [] } = options;
  const { ecosystems, bots } = await loadRegistry(context);
  const facts = await detectFacts(fs, { ecosystems, ci: builtins.ci });
  const config = context.config.repo?.modules;
  const reports = artifacts && { artifacts, reports: reportsIn(artifacts) };
  const optional = { ...(config && { config }), ...reports };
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
