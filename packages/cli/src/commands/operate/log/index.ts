import { exitCodes, type Command } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import {
  openDefaultRunLog,
  type RunEntry,
  type RunFilter,
  type RunLogOpener,
} from '../../../runtime/history/run-log.ts';

export interface LogView {
  entries: RunEntry[];
}

export function logCommand(openLog: RunLogOpener = openDefaultRunLog): Command<LogView> {
  return {
    name: 'operate:log',
    aliases: [],
    scope: 'read',
    summary: 'Read the run log the daemon keeps, newest first',
    options: {
      repo: { type: 'string' },
      since: { type: 'string' },
      command: { type: 'string' },
      pr: { type: 'string' },
      limit: { type: 'string' },
    },
    run: async (ctx) => {
      const log = openLog(ctx.env, ctx.home);
      try {
        return {
          result: { entries: log.query(filterOf(ctx.values)) },
          effects: [],
          exitCode: exitCodes.ok,
        };
      } finally {
        log.close();
      }
    },
    render: ({ entries }) =>
      entries.length === 0 ? 'No runs recorded.' : entries.map(renderEntry).join('\n'),
  };
}

function filterOf(values: Record<string, unknown>): RunFilter {
  const text = (name: string) => (typeof values[name] === 'string' ? values[name] : undefined);
  const since = text('since');
  if (since !== undefined && Number.isNaN(Date.parse(since)))
    throw new CliError(`--since is not a date: ${since}`);
  return {
    repo: text('repo'),
    since: since && new Date(since).toISOString(),
    command: text('command'),
    pull: numberOf('pr', text('pr')),
    limit: numberOf('limit', text('limit')),
  };
}

function numberOf(name: string, value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0)
    throw new CliError(`--${name} must be a positive integer`);
  return number;
}

function renderEntry(entry: RunEntry): string {
  const target = entry.pull === undefined ? entry.repo : `${entry.repo}#${entry.pull}`;
  return `${entry.at}  ${String(entry.code).padEnd(2)}${entry.command.padEnd(16)}${target}`;
}
