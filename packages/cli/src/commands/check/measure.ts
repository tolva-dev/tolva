import { detectFacts, runCheck, type FileSystem, type Module } from '@tolva/core';
import type { CommandContext } from '../../command.ts';

export async function measure(
  fs: FileSystem,
  modules: Module[],
  context: CommandContext,
  history: ReadonlyMap<string, readonly number[]>,
) {
  const facts = await detectFacts(fs);
  const config = context.config.repo?.modules;
  const select = context.positionals;
  return runCheck({ modules, fs, facts, select, history, ...(config && { config }) });
}
