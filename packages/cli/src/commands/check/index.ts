import { detectFacts, runCheck, type CheckReport, type FileSystem, type Module } from '@tolva/core';
import { builtinModules } from '@tolva/modules';
import { exitCodes, type Command, type CommandContext } from '../../command.ts';
import { CliError } from '../../errors.ts';
import { nodeFileSystem } from '../../filesystem.ts';
import { renderReport } from './render.ts';
import { toSarif } from './sarif.ts';

const formats = ['table', 'json', 'sarif'];
const thresholds = ['none', 'any', 'breach'];

export function checkCommand(
  modules: Module[] = builtinModules,
  fileSystem: (root: string) => FileSystem = nodeFileSystem,
): Command<CheckReport> {
  return {
    name: 'quality:check',
    aliases: ['check'],
    scope: 'read',
    summary: 'Measure quality aspects, indicators, and signals',
    options: { format: { type: 'string' }, 'fail-on': { type: 'string' } },
    async run(context) {
      const { format, threshold } = parseOptions(context);
      const fs = fileSystem(context.cwd);
      const facts = await detectFacts(fs);
      const config = context.config.repo?.modules;
      const select = context.positionals;
      const report = await runCheck({ modules, fs, facts, select, ...(config && { config }) });
      const exitCode = failed(report, threshold) ? exitCodes.negative : exitCodes.ok;
      return {
        result: report,
        effects: [],
        exitCode,
        ...(format === 'sarif' && { output: toSarif(report) }),
      };
    },
    render: renderReport,
  };
}

function parseOptions({ values }: CommandContext) {
  const format = String(values.format ?? 'table');
  const threshold = String(values['fail-on'] ?? 'none');
  if (!formats.includes(format)) {
    throw new CliError(`--format must be one of ${formats.join(', ')}`);
  }
  if (threshold === 'new') {
    throw new CliError('--fail-on new needs --diff, which is not available yet');
  }
  if (!thresholds.includes(threshold)) {
    throw new CliError(`--fail-on must be one of ${thresholds.join(', ')}`);
  }
  return { format, threshold };
}

function failed(report: CheckReport, threshold: string): boolean {
  const indicators = report.aspects.flatMap((aspect) => aspect.indicators);
  if (threshold === 'any') return indicators.some((indicator) => indicator.value > 0);
  if (threshold === 'breach') return indicators.some((indicator) => indicator.status === 'breach');
  return false;
}
