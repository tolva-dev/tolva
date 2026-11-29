import { entryFromReport, seriesOf, type Module } from '@tolva/core';
import { builtinModules, failedTestIds, testsArtifact, testsIn } from '@tolva/modules';
import { exitCodes, type Command, type CommandContext } from '../command.ts';
import type { Forge } from '@tolva/forge';
import { artifactsFrom, forgeArtifacts } from '../artifacts.ts';
import { originForge } from '../forge.ts';
import { CliError } from '../errors.ts';
import { nodeFileSystem } from '../filesystem.ts';
import { git } from '../git.ts';
import {
  appendHistory,
  fetchHistory,
  historyBranch,
  pushHistory,
  readHistory,
} from '../history-store.ts';
import { loadPurpose } from '../purpose.ts';
import { measure } from './check/measure.ts';
import { resolveModules } from '../plugins.ts';

export interface RecordResult {
  commit: string;
  recorded: boolean;
  values: Record<string, number>;
}

export type ForgeFactory = (
  root: string,
  env: Record<string, string | undefined>,
) => Promise<Forge>;

export function recordCommand(
  modules: Module[] = builtinModules,
  forgeFor: ForgeFactory = originForge,
): Command<RecordResult> {
  return {
    name: 'quality:record',
    aliases: [],
    scope: 'github',
    summary: `Record the indicator values of HEAD in the ${historyBranch} branch`,
    options: { local: { type: 'boolean' }, artifacts: { type: 'string' } },
    run: async (context) => record(context, await resolveModules(context, modules), forgeFor),
    render: ({ commit, recorded, values }) =>
      recorded
        ? `Recorded ${Object.keys(values).length} indicators for ${commit.slice(0, 7)}`
        : `${commit.slice(0, 7)} is already recorded`,
  };
}

async function record(context: CommandContext, modules: Module[], forgeFor: ForgeFactory) {
  const root = context.cwd;
  if ((await git(root, ['status', '--porcelain'])).trim()) {
    throw new CliError('the working tree has uncommitted changes; quality:record measures HEAD');
  }
  const commit = (await git(root, ['rev-parse', 'HEAD'])).trim();
  await fetchHistory(root);
  const history = await readHistory(root);
  if (history.some((entry) => entry.commit === commit)) {
    return { result: { commit, recorded: false, values: {} }, effects: [], exitCode: exitCodes.ok };
  }
  const fs = nodeFileSystem(root);
  const weights = (await loadPurpose(fs))?.weights ?? {};
  const artifacts = await artifactsFor(context, forgeFor, commit);
  const options = {
    modules,
    context,
    history: seriesOf(history),
    records: history,
    weights,
    artifacts,
  };
  const report = await measure(fs, options);
  const failed = await failedTestsIn(artifacts);
  const entry = {
    ...entryFromReport(report, commit, new Date().toISOString()),
    ...(failed && { failedTests: failed }),
  };
  const effects = await write(root, entry, context);
  return {
    result: { commit, recorded: true, values: entry.values },
    effects,
    exitCode: exitCodes.ok,
  };
}

async function write(
  root: string,
  entry: Parameters<typeof appendHistory>[1],
  context: CommandContext,
) {
  const push = context.values.local !== true;
  if (context.dryRun) {
    const planned = [{ kind: 'record-history', target: historyBranch, applied: false }];
    return push ? [...planned, { kind: 'push', target: historyBranch, applied: false }] : planned;
  }
  const ref = await appendHistory(root, entry);
  if (push) await pushHistory(root);
  const recorded = [{ kind: 'record-history', target: historyBranch, applied: true, ref }];
  return push
    ? [...recorded, { kind: 'push', target: historyBranch, applied: true, ref }]
    : recorded;
}

async function artifactsFor(context: CommandContext, forgeFor: ForgeFactory, commit: string) {
  const local = context.values.artifacts;
  if (typeof local === 'string') return artifactsFrom(context.cwd, local);
  const forge = await forgeFor(context.cwd, context.env).catch(() => undefined);
  return forge ? forgeArtifacts(forge, commit) : artifactsFrom(context.cwd, undefined);
}

async function failedTestsIn(artifacts: Awaited<ReturnType<typeof artifactsFor>>) {
  const files = await artifacts.get(testsArtifact);
  return files ? failedTestIds(testsIn(files)) : undefined;
}
