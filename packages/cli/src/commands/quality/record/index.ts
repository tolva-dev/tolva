import {
  entryFromReport,
  failedTestIds,
  reportArtifacts,
  seriesOf,
  type Module,
} from '@tolva/core';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { commitAuthor, type Forge, type GitAuthor } from '@tolva/forge';
import { artifactsFrom, forgeArtifacts } from '../../../runtime/forge/artifacts.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { git } from '../../../runtime/git/git.ts';
import {
  appendHistory,
  fetchHistory,
  historyBranch,
  pushHistory,
  readHistory,
} from '../../../runtime/history/history-store.ts';
import { loadPurpose } from '../../../runtime/config/purpose.ts';
import { measure } from '../check/measure.ts';
import { loadRegistry, resolveModules } from '../../../runtime/plugins.ts';
import type { Registry } from '../../../runtime/registry.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';
import { reportsIn } from '../../../runtime/reports.ts';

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
    scope: 'forge',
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
  const forge = await forgeOf(context, forgeFor);
  const artifacts = await artifactsFor(context, forge, commit);
  const options = {
    modules,
    context,
    history: seriesOf(history),
    records: history,
    weights,
    artifacts,
  };
  const report = await measure(fs, options);
  const failed = await failedTestsIn(artifacts, (await loadRegistry(context)).reports);
  const entry = {
    ...entryFromReport(report, commit, new Date().toISOString()),
    ...(failed && { failedTests: failed }),
  };
  const effects = await write(root, entry, context, commitAuthor(forge?.identity));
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
  author: GitAuthor | undefined,
) {
  const push = context.values.local !== true;
  if (context.dryRun) {
    const planned = [{ kind: 'record-history', target: historyBranch, applied: false }];
    return push ? [...planned, { kind: 'push', target: historyBranch, applied: false }] : planned;
  }
  const ref = await appendHistory(root, entry, author);
  if (push) await pushHistory(root);
  const recorded = [{ kind: 'record-history', target: historyBranch, applied: true, ref }];
  return push
    ? [...recorded, { kind: 'push', target: historyBranch, applied: true, ref }]
    : recorded;
}

async function forgeOf(context: CommandContext, forgeFor: ForgeFactory) {
  if (typeof context.values.artifacts === 'string') return undefined;
  return forgeFor(context.cwd, context.env).catch(() => undefined);
}

async function artifactsFor(context: CommandContext, forge: Forge | undefined, commit: string) {
  const local = context.values.artifacts;
  if (typeof local === 'string') return artifactsFrom(context.cwd, local);
  return forge ? forgeArtifacts(forge, commit) : artifactsFrom(context.cwd, undefined);
}

async function failedTestsIn(
  artifacts: Awaited<ReturnType<typeof artifactsFor>>,
  formats: Registry['reports'],
) {
  if (!(await artifacts.get(reportArtifacts.tests))) return undefined;
  return failedTestIds(await reportsIn(artifacts, formats).read(reportArtifacts.tests));
}
