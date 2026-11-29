import {
  detectFacts,
  runCheck,
  type ArtifactSource,
  type Aspect,
  type FileSystem,
  type Module,
  type Weight,
} from '@tolva/core';
import type { CommandContext } from '../../command.ts';

export interface MeasureOptions {
  modules: Module[];
  context: CommandContext;
  history: ReadonlyMap<string, readonly number[]>;
  weights: Partial<Record<Aspect, Weight>>;
  artifacts?: ArtifactSource;
}

export async function measure(fs: FileSystem, options: MeasureOptions) {
  const { modules, context, history, weights, artifacts } = options;
  const facts = await detectFacts(fs);
  const config = context.config.repo?.modules;
  const select = context.positionals;
  const optional = { ...(config && { config }), ...(artifacts && { artifacts }) };
  return runCheck({ modules, fs, facts, select, history, weights, ...optional });
}
