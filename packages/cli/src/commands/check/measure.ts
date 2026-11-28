import {
  detectFacts,
  runCheck,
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
}

export async function measure(
  fs: FileSystem,
  { modules, context, history, weights }: MeasureOptions,
) {
  const facts = await detectFacts(fs);
  const config = context.config.repo?.modules;
  const select = context.positionals;
  return runCheck({ modules, fs, facts, select, history, weights, ...(config && { config }) });
}
