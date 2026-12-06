import { counterRows, rateKinds, ratesOf, type RateRow, type RunEvent } from '@tolva/core';
import { exitCodes, type Command } from '../../../runtime/cli/command.ts';
import {
  openDefaultRunLog,
  type RunLog,
  type RunLogOpener,
} from '../../../runtime/history/run-log.ts';
import { renderRates } from './render.ts';
import { windowStart } from '../window.ts';
import { commandSpecs } from '../../../command-specs.ts';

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
    ...commandSpecs['operate:rates'],
    run: async (ctx) => {
      const repo = typeof ctx.values.repo === 'string' ? ctx.values.repo : undefined;
      const since = windowStart(ctx.values.since, now(), windowDays);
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
