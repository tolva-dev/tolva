import { counterRows, rateKinds, ratesOf, type RateRow, type RunEvent } from '@tolva/core';
import { exitCodes, type Command } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import {
  openDefaultRunLog,
  type RunLog,
  type RunLogOpener,
} from '../../../runtime/history/run-log.ts';
import { renderRates } from './render.ts';

export interface RatesView {
  /** The start of the window, as an ISO time. */
  since: string;
  rows: RateRow[];
}

/** The default window: the run log's default retention. */
const windowDays = 90;

export function ratesCommand(
  openLog: RunLogOpener = openDefaultRunLog,
  now: () => Date = () => new Date(),
): Command<RatesView> {
  return {
    name: 'operate:rates',
    aliases: [],
    scope: 'read',
    summary: 'Merge, revert, override, and accept rates per repository, origin, and rule',
    options: { repo: { type: 'string' }, since: { type: 'string' } },
    run: async (ctx) => {
      const repo = typeof ctx.values.repo === 'string' ? ctx.values.repo : undefined;
      const since = sinceOf(ctx.values.since, now());
      const log = openLog(ctx.env, ctx.home);
      try {
        const rows = ratesOf(eventsOf(log, repo, since), since);
        return { result: { since, rows }, effects: [], exitCode: exitCodes.ok };
      } finally {
        log.close();
      }
    },
    render: renderRates,
  };
}

/**
 * The events rates read: those recorded in the window, and every `pull/outcome`, which is dated
 * by when it happened on the forge rather than when it was recorded.
 */
function eventsOf(log: RunLog, repo: string | undefined, since: string): RunEvent[] {
  return rateKinds.flatMap((kind) =>
    log.query({
      repo,
      kind,
      since: kind === 'pull/outcome' ? undefined : since,
      limit: counterRows,
    }),
  );
}

function sinceOf(value: unknown, now: Date): string {
  if (typeof value !== 'string')
    return new Date(now.getTime() - windowDays * 86_400_000).toISOString();
  if (Number.isNaN(Date.parse(value))) throw new CliError(`--since is not a date: ${value}`);
  return new Date(value).toISOString();
}
