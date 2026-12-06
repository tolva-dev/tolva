import {
  counterRows,
  parseSubject,
  usageKinds,
  usageSummary,
  type RunEvent,
  type UsageSummary,
} from '@tolva/core';
import { exitCodes, type Command } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import {
  openDefaultRunLog,
  type RunLog,
  type RunLogOpener,
} from '../../../runtime/history/run-log.ts';
import { commandSpecs } from '../../../command-specs.ts';
import { renderUsage } from './render.ts';
import { windowStart } from '../window.ts';

export interface UsageView extends UsageSummary {
  /** The start of the window, as an ISO time. */
  since: string;
}

interface UsageFilter {
  repo: string | undefined;
  subject: string | undefined;
  since: string;
}

/** The default window: thirty days. */
const windowDays = 30;

export function usageCommand(
  openLog: RunLogOpener = openDefaultRunLog,
  now: () => Date = () => new Date(),
): Command<UsageView> {
  return {
    ...commandSpecs['operate:usage'],
    run: async (ctx) => {
      const filter = filterOf(ctx.values, now());
      const log = openLog(ctx.env, ctx.home);
      try {
        const summary = usageSummary(eventsOf(log, filter), filter.since);
        return { result: { since: filter.since, ...summary }, effects: [], exitCode: exitCodes.ok };
      } finally {
        log.close();
      }
    },
    render: renderUsage,
  };
}

/** The events usage reads: those of the window, and every `pull/outcome`, dated by the forge. */
function eventsOf(log: RunLog, { repo, subject, since }: UsageFilter): RunEvent[] {
  return usageKinds.flatMap((kind) =>
    log.query({
      ...{ repo, subject, kind, limit: counterRows },
      since: kind === 'pull/outcome' ? undefined : since,
    }),
  );
}

function filterOf(values: Record<string, unknown>, now: Date): UsageFilter {
  const text = (name: string) => (typeof values[name] === 'string' ? values[name] : undefined);
  return {
    repo: text('repo'),
    subject: subjectOf(text('subject')),
    since: windowStart(values.since, now, windowDays),
  };
}

function subjectOf(subject: string | undefined): string | undefined {
  if (subject === undefined || parseSubject(subject)) return subject;
  throw new CliError(`--subject is not pull/<n>, issue/<n>, spec/<n>, or repository: ${subject}`);
}
