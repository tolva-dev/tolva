import { entryFromReport, seriesOf, type Module } from '@tolva/core';
import { builtinModules } from '@tolva/modules';
import { exitCodes, type Command, type CommandContext } from '../command.ts';
import { artifactsFrom } from '../artifacts.ts';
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

export interface RecordResult {
  commit: string;
  recorded: boolean;
  values: Record<string, number>;
}

export function recordCommand(modules: Module[] = builtinModules): Command<RecordResult> {
  return {
    name: 'quality:record',
    aliases: [],
    scope: 'github',
    summary: `Record the indicator values of HEAD in the ${historyBranch} branch`,
    options: { local: { type: 'boolean' }, artifacts: { type: 'string' } },
    run: (context) => record(context, modules),
    render: ({ commit, recorded, values }) =>
      recorded
        ? `Recorded ${Object.keys(values).length} indicators for ${commit.slice(0, 7)}`
        : `${commit.slice(0, 7)} is already recorded`,
  };
}

async function record(context: CommandContext, modules: Module[]) {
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
  const artifacts = artifactsFrom(root, context.values.artifacts);
  const options = { modules, context, history: seriesOf(history), weights, artifacts };
  const report = await measure(fs, options);
  const entry = entryFromReport(report, commit, new Date().toISOString());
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
