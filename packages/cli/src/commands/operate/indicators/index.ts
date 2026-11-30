import type { Direction, HistoryEntry } from '@tolva/core';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { readHistory } from '../../../runtime/history/history-store.ts';
import { openDefaultRunLog, type RunLogOpener } from '../../../runtime/history/run-log.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import { repositoryRoot } from '../repository-root.ts';
import { renderIndicators } from './render.ts';
import {
  indicatorSeries,
  pointsFromEvents,
  pointsFromHistory,
  type IndicatorSeries,
  type SourcedPoint,
} from './series.ts';

export interface IndicatorsView {
  /** The start of the window as an ISO time, or null for everything recorded. */
  since: string | null;
  series: IndicatorSeries[];
}

/** The most `indicator/value` events one call reads. */
const eventLimit = 20_000;

export function indicatorsCommand(
  openLog: RunLogOpener = openDefaultRunLog,
  historyOf: (root: string) => Promise<HistoryEntry[]> = readHistory,
): Command<IndicatorsView> {
  return {
    name: 'operate:indicators',
    aliases: [],
    scope: 'read',
    summary: 'Indicator series per repository with high-water mark, drawdown, and trend',
    options: { repo: { type: 'string' }, since: { type: 'string' } },
    run: async (ctx) => {
      const repo = typeof ctx.values.repo === 'string' ? ctx.values.repo : undefined;
      const since = sinceOf(ctx.values.since);
      const recorded = [
        ...logPoints(ctx, openLog, repo, since),
        ...(await historyPoints(ctx, historyOf, repo, since)),
      ];
      const series = indicatorSeries(recorded, await directions(ctx));
      return { result: { since, series }, effects: [], exitCode: exitCodes.ok };
    },
    render: renderIndicators,
  };
}

function logPoints(
  ctx: CommandContext,
  openLog: RunLogOpener,
  repo: string | undefined,
  since: string | null,
): SourcedPoint[] {
  const log = openLog(ctx.env, ctx.home);
  try {
    const kind = 'indicator/value';
    const query = { repo, kind, subject: 'repository', since: since ?? undefined } as const;
    return pointsFromEvents(log.query({ ...query, limit: eventLimit }));
  } finally {
    log.close();
  }
}

/** `tolva/history` of the repository's clone or working directory, when there is one. */
async function historyPoints(
  ctx: CommandContext,
  historyOf: (root: string) => Promise<HistoryEntry[]>,
  repo: string | undefined,
  since: string | null,
): Promise<SourcedPoint[]> {
  const located = await repositoryRoot(ctx, repo);
  if (!located) return [];
  const entries = await historyOf(located.root);
  return pointsFromHistory(located.repo, entries).filter(
    (point) => since === null || point.at >= since,
  );
}

/** Each indicator's direction from the rules the registry knows; `down` (a count) otherwise. */
async function directions(ctx: CommandContext): Promise<(indicator: string) => Direction> {
  const rules = (await loadRegistry(ctx)).modules.flatMap((module) => module.rules);
  const byId = new Map(rules.map((rule) => [rule.id, rule.metric?.direction ?? 'down'] as const));
  return (indicator) => byId.get(indicator) ?? 'down';
}

function sinceOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (Number.isNaN(Date.parse(value))) throw new CliError(`--since is not a date: ${value}`);
  return new Date(value).toISOString();
}
