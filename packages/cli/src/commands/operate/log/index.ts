import { eventKinds, parseSubject, type EventKind, type RunEvent } from '@tolva/core';
import { exitCodes, type Command } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import {
  openDefaultRunLog,
  type EventFilter,
  type RunLogOpener,
} from '../../../runtime/history/run-log.ts';
import { renderEvent } from './render.ts';

export interface LogView {
  events: RunEvent[];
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
      kind: { type: 'string' },
      subject: { type: 'string' },
      command: { type: 'string' },
      pr: { type: 'string' },
      limit: { type: 'string' },
    },
    run: async (ctx) => {
      const log = openLog(ctx.env, ctx.home);
      try {
        return {
          result: { events: log.query(filterOf(ctx.values)) },
          effects: [],
          exitCode: exitCodes.ok,
        };
      } finally {
        log.close();
      }
    },
    render: ({ events }) =>
      events.length === 0 ? 'Nothing recorded.' : events.map(renderEvent).join('\n'),
  };
}

function filterOf(values: Record<string, unknown>): EventFilter {
  const text = (name: string) => (typeof values[name] === 'string' ? values[name] : undefined);
  const pull = numberOf('pr', text('pr'));
  return {
    repo: text('repo'),
    since: sinceOf(text('since')),
    kind: kindOf(text('kind')),
    subject: pull === undefined ? subjectOf(text('subject')) : `pull/${pull}`,
    command: text('command'),
    limit: numberOf('limit', text('limit')),
  };
}

function sinceOf(since: string | undefined): string | undefined {
  if (since !== undefined && Number.isNaN(Date.parse(since)))
    throw new CliError(`--since is not a date: ${since}`);
  return since && new Date(since).toISOString();
}

/** One of tolva's kinds, or a plugin's `<plugin>:<kind>`. */
function kindOf(kind: string | undefined): EventKind | undefined {
  if (kind === undefined || eventKinds.includes(kind as EventKind) || kind.includes(':'))
    return kind as EventKind;
  throw new CliError(`unknown --kind ${kind}; use ${eventKinds.join(', ')}, or <plugin>:<kind>`);
}

function subjectOf(subject: string | undefined): string | undefined {
  if (subject === undefined || parseSubject(subject)) return subject;
  throw new CliError(`--subject is not pull/<n>, issue/<n>, spec/<n>, or repository: ${subject}`);
}

function numberOf(name: string, value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0)
    throw new CliError(`--${name} must be a positive integer`);
  return number;
}
