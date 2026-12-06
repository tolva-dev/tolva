import {
  entryFromReport,
  failedTestIds,
  reportArtifacts,
  repositorySubject,
  seriesOf,
  type CheckReport,
  type Module,
} from '@tolva/core';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { commitAuthor, slugOf, type Forge } from '@tolva/forge';
import { artifactsFrom } from '../../../runtime/forge/artifacts.ts';
import { ciArtifacts } from '../../../runtime/forge/ci-artifacts.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { git } from '../../../runtime/git/git.ts';
import {
  appendHistory,
  fetchHistory,
  historyBranch,
  readHistory,
} from '../../../runtime/history/history-store.ts';
import { recordMeasurement, repositoryScope } from '../../../runtime/history/measurements.ts';
import { recordOutcomes } from './outcomes.ts';
import { recordRuntime, type RuntimeRecord } from './runtime.ts';
import { recordAndPush } from './push.ts';
import { loadPurpose } from '../../../runtime/config/purpose.ts';
import { measure } from '../check/measure.ts';
import { loadRegistry, resolveModules } from '../../../runtime/plugins.ts';
import type { Registry } from '../../../runtime/registry.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';
import { reportsIn } from '../../../runtime/reports.ts';
import { toolSource } from '../../../runtime/tools/local.ts';
import { commandSpecs } from '../../../command-specs.ts';
import { assertBundleOf, bundleArtifactSource } from '../../../runtime/measure/option.ts';

export interface RecordResult {
  commit: string;
  recorded: boolean;
  values: Record<string, number>;
  /** How many packages were recorded beside the repository, in a repository with packages. */
  packages?: number;
  /** With `--runtime`: whether the commit's runtime results were recorded now or before. */
  runtime?: RuntimeRecord;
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
    ...commandSpecs['quality:record'],
    run: async (context) => record(context, await resolveModules(context, modules), forgeFor),
    render: (result) => `${renderValues(result)}${renderRuntime(result.runtime)}`,
  };
}

async function record(context: CommandContext, modules: Module[], forgeFor: ForgeFactory) {
  const root = context.cwd;
  if ((await git(root, ['status', '--porcelain'])).trim()) {
    throw new CliError('the working tree has uncommitted changes; quality:record measures HEAD');
  }
  const commit = (await git(root, ['rev-parse', 'HEAD'])).trim();
  await assertBundleOf(context, commit);
  const forge = await forgeOf(context, forgeFor);
  const registry = await loadRegistry(context);
  if (forge) await recordOutcomes(context, forge, registry.bots);
  await fetchHistory(root);
  const history = await readHistory(root);
  if (history.some((entry) => entry.commit === commit)) {
    const runtime = await recordRuntimeOf(context, forge, commit, registry.forges);
    const result = { commit, recorded: false, values: {}, ...(runtime && { runtime }) };
    return { result, effects: [], exitCode: exitCodes.ok };
  }
  const fs = nodeFileSystem(root);
  const weights = (await loadPurpose(fs))?.weights ?? {};
  const artifacts = await artifactsFor(context, forge, commit);
  const options = {
    modules,
    context,
    history: seriesOf(history),
    records: history,
    weights,
    artifacts,
    tools: toolSource(context, root, commit),
  };
  const report = await measure(fs, options);
  const runtime = await recordValues(context, forge, commit, report, registry.forges);
  const failed = await failedTestsIn(artifacts, registry.reports);
  const entry = {
    ...entryFromReport(report, commit, new Date().toISOString()),
    ...(failed && { failedTests: failed }),
  };
  const effects = await write(context, entry, forge);
  return {
    result: {
      ...{ commit, recorded: true, values: entry.values },
      ...(entry.packages && { packages: Object.keys(entry.packages).length }),
      ...(runtime && { runtime }),
    },
    effects,
    exitCode: exitCodes.ok,
  };
}

/** The measurement, and with `--runtime` the claim cases and smoke checks, of the commit. */
async function recordValues(
  context: CommandContext,
  forge: Forge | undefined,
  commit: string,
  report: CheckReport,
  forges: Registry['forges'],
) {
  const scope = await scopeOf(context, forge, commit, forges);
  if (!scope) return undefined;
  recordMeasurement(context.events, scope, report);
  return recordRuntime(context, scope);
}

/** With `--runtime`, the runtime results of a commit whose values were recorded before. */
async function recordRuntimeOf(
  context: CommandContext,
  forge: Forge | undefined,
  commit: string,
  forges: Registry['forges'],
) {
  if (context.values.runtime !== true) return undefined;
  const scope = await scopeOf(context, forge, commit, forges);
  return scope && recordRuntime(context, scope);
}

async function scopeOf(
  context: CommandContext,
  forge: Forge | undefined,
  commit: string,
  forges: Registry['forges'],
) {
  const repo = forge ? slugOf(forge.repo) : (await repositoryScope(context.cwd, forges))?.repo;
  return repo ? { repo, subject: repositorySubject, version: commit } : undefined;
}

function renderValues({ commit, recorded, values, packages }: RecordResult): string {
  const inPackages = packages === undefined ? '' : ` and ${packages} packages`;
  return recorded
    ? `Recorded ${Object.keys(values).length} indicators${inPackages} for ${commit.slice(0, 7)}`
    : `${commit.slice(0, 7)} is already recorded`;
}

function renderRuntime(runtime: RuntimeRecord | undefined): string {
  if (runtime === undefined) return '';
  return runtime === 'recorded'
    ? '; recorded its runtime results'
    : '; runtime results already recorded';
}

async function write(
  context: CommandContext,
  entry: Parameters<typeof appendHistory>[1],
  forge: Forge | undefined,
) {
  const push = context.values.local !== true;
  if (push && !forge) throw new CliError(noForgeToPush);
  if (context.dryRun) {
    const planned = [{ kind: 'record-history', target: historyBranch, applied: false }];
    return push ? [...planned, { kind: 'push', target: historyBranch, applied: false }] : planned;
  }
  if (push && forge) return recordAndPush(context, forge, entry);
  const ref = await appendHistory(context.cwd, entry, commitAuthor(forge?.identity));
  return [{ kind: 'record-history', target: historyBranch, applied: true, ref }];
}

const noForgeToPush = `no forge credential to push ${historyBranch} with; configure one, or record with --local`;

/** The forge for artifacts and the push: none with --artifacts unless the push needs it. */
async function forgeOf(context: CommandContext, forgeFor: ForgeFactory) {
  const given = [context.values.artifacts, context.values.bundle].some(
    (v) => typeof v === 'string',
  );
  if (given && context.values.local === true) return undefined;
  return forgeFor(context.cwd, context.env).catch(() => undefined);
}

async function artifactsFor(context: CommandContext, forge: Forge | undefined, commit: string) {
  const bundled = await bundleArtifactSource(context);
  if (bundled) return bundled;
  const local = context.values.artifacts;
  if (typeof local === 'string') return artifactsFrom(context.cwd, local);
  return ciArtifacts(context, forge, commit);
}

async function failedTestsIn(
  artifacts: Awaited<ReturnType<typeof artifactsFor>>,
  formats: Registry['reports'],
) {
  if (!(await artifacts.get(reportArtifacts.tests))) return undefined;
  return failedTestIds(await reportsIn(artifacts, formats).read(reportArtifacts.tests));
}
