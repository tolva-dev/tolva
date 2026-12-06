import {
  diffReports,
  withoutParts,
  newSignals,
  seriesOf,
  type CheckReport,
  type DiffReport,
  type FileSystem,
  type HistoryEntry,
  type MeasurementScope,
  type Module,
} from '@tolva/core';
import { exitCodes, type Command, type CommandContext } from '@tolva/runtime/cli/command.ts';
import { artifactsFrom } from '@tolva/runtime/forge/artifacts.ts';
import { CliError } from '@tolva/runtime/cli/errors.ts';
import { nodeFileSystem } from '@tolva/runtime/git/filesystem.ts';
import { gitFileSystem } from '@tolva/runtime/git/git-filesystem.ts';
import { readHistory } from '@tolva/runtime/history/history-store.ts';
import { recordMeasurement, repositoryScope } from '@tolva/runtime/history/measurements.ts';
import { loadPurpose } from '@tolva/runtime/config/purpose.ts';
import { bundleIdentity, cachedBaseReport } from './base-cache.ts';
import { measure } from './measure.ts';
import type { AnyIndicator } from './indicator-line.ts';
import { renderReport } from './render.ts';
import { toSarif } from './sarif.ts';
import { ownerRegistry, resolveModules } from '@tolva/runtime/plugins.ts';
import type { Registry } from '@tolva/runtime/registry.ts';
import { revisionPolicy } from '@tolva/runtime/config/policy.ts';
import { builtinModules } from '@tolva/runtime/builtins/index.ts';
import { toolSource } from '@tolva/runtime/tools/local.ts';
import { commandSpecs } from '../../../command-specs.ts';
import { bundleArtifactSource, headBundle } from '@tolva/runtime/measure/option.ts';

export interface CheckSources {
  workingTree(root: string): FileSystem;
  revision(root: string, revision: string): Promise<FileSystem>;
  history(root: string): Promise<HistoryEntry[]>;
  /** Where the measurement is recorded in the run log; nothing is recorded without one. */
  scope?(root: string, forges: Registry['forges']): Promise<MeasurementScope | undefined>;
}

const formats = ['table', 'json', 'sarif'];
const thresholds = ['none', 'any', 'breach', 'new'];
export const defaultSources: CheckSources = {
  workingTree: nodeFileSystem,
  revision: gitFileSystem,
  history: readHistory,
  scope: repositoryScope,
};

export function checkCommand(
  modules: Module[] = builtinModules,
  sources: CheckSources = defaultSources,
): Command<CheckReport | DiffReport> {
  return {
    ...commandSpecs['quality:check'],
    async run(invoked) {
      const { format, threshold, base } = parseOptions(invoked);
      const context = base ? await revisionPolicy(invoked, base) : invoked;
      const workingTree = sources.workingTree(context.cwd);
      const records = await sources.history(context.cwd);
      const history = seriesOf(records);
      const weights = (await loadPurpose(workingTree))?.weights ?? {};
      const artifacts =
        (await bundleArtifactSource(context)) ??
        artifactsFrom(context.cwd, context.values.artifacts);
      const active = await resolveModules(context, modules);
      const options = {
        modules: active,
        context,
        history,
        records,
        weights,
        select: context.positionals,
      };
      const tools = (revision?: string) => toolSource(context, context.cwd, revision);
      const headTools = toolSource(context, context.cwd, undefined, headBundle(context, !base));
      const head = await measure(workingTree, { ...options, artifacts, tools: headTools });
      const baseFs = base && (await sources.revision(context.cwd, base));
      const baseOptions = { ...options, tools: tools(base) };
      const baseReport =
        baseFs &&
        (await cachedBaseReport(
          { root: context.cwd, revision: base, inputs: await baseInputs(context) },
          baseOptions,
          (measured) => measure(baseFs, measured),
        ));
      const report = base && baseReport ? diffReports(baseReport, head, base) : withoutParts(head);
      const scope = await sources.scope?.(context.cwd, (await ownerRegistry(context)).forges);
      if (scope) recordMeasurement(context.events, scope, report);
      const exitCode = failed(report, threshold) ? exitCodes.negative : exitCodes.ok;
      const output = format === 'sarif' ? { output: toSarif(report) } : {};
      return { result: report, effects: [], exitCode, ...output };
    },
    render: renderReport,
  };
}

/** The base's tools pick up `--bundle` (trusted) when it measured the base tree. */
async function baseInputs(context: CommandContext) {
  return { bundle: await bundleIdentity(headBundle(context, true)) };
}

function parseOptions({ values }: CommandContext) {
  const format = String(values.format ?? 'table');
  const threshold = String(values['fail-on'] ?? 'none');
  const base = typeof values.diff === 'string' ? values.diff : undefined;
  if (!formats.includes(format)) {
    throw new CliError(`--format must be one of ${formats.join(', ')}`);
  }
  if (!thresholds.includes(threshold)) {
    throw new CliError(`--fail-on must be one of ${thresholds.join(', ')}`);
  }
  if (threshold === 'new' && !base) throw new CliError('--fail-on new needs --diff <base>');
  return { format, threshold, base };
}

function failed(report: CheckReport | DiffReport, threshold: string): boolean {
  const aspects: readonly { indicators: readonly AnyIndicator[] }[] = report.aspects;
  const indicators = aspects.flatMap((aspect) => aspect.indicators);
  if (threshold === 'any') return indicators.some((indicator) => indicator.value > 0);
  if (threshold === 'breach') return indicators.some((indicator) => indicator.status === 'breach');
  if (threshold === 'new') return 'base' in report && newSignals(report).length > 0;
  return false;
}
