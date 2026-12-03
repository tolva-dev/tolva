import {
  evaluateIndicator,
  type Direction,
  type HistoryEntry,
  type IndicatorStatus,
  type RunEvent,
  type Trend,
} from '@tolva/core';

export interface IndicatorPoint {
  at: string;
  commit: string | null;
  value: number;
  /** As recorded with the run log's value; null for a `tolva/history` value nothing judged here. */
  status: IndicatorStatus | null;
}

export interface IndicatorSeries {
  repo: string;
  indicator: string;
  direction: Direction;
  /** Oldest first, one per default-branch commit. */
  points: IndicatorPoint[];
  latest: number;
  /** The high-water mark: the best value in the series. */
  best: number;
  drawdown: number;
  trend: Trend | null;
}

export interface SourcedPoint extends IndicatorPoint {
  repo: string;
  indicator: string;
  source: 'history' | 'run-log';
}

/** One series per repository and indicator, with its high-water mark, drawdown, and trend. */
export function indicatorSeries(
  points: readonly SourcedPoint[],
  directionOf: (repo: string, indicator: string) => Direction,
): IndicatorSeries[] {
  const groups = Map.groupBy(points, (point) => `${point.repo}\0${point.indicator}`);
  return [...groups.keys()].toSorted().map((key) => seriesOf(groups.get(key) ?? [], directionOf));
}

/** The repository-level `indicator/value` events: the values of default-branch commits. */
export function pointsFromEvents(events: readonly RunEvent[]): SourcedPoint[] {
  return events.flatMap((event) =>
    event.kind === 'indicator/value' && event.subject.kind === 'repository'
      ? [{ ...pointOf(event), repo: event.repo, source: 'run-log' as const }]
      : [],
  );
}

export function pointsFromHistory(repo: string, entries: readonly HistoryEntry[]): SourcedPoint[] {
  return entries.flatMap(({ commit, recordedAt, values }) =>
    Object.entries(values).map(([indicator, value]) => ({
      repo,
      indicator,
      at: recordedAt,
      commit,
      value,
      status: null,
      source: 'history' as const,
    })),
  );
}

function pointOf(event: RunEvent & { kind: 'indicator/value' }) {
  const { indicator, value, status } = event.payload;
  return { indicator, at: event.at, commit: event.version, value, status };
}

function seriesOf(
  group: SourcedPoint[],
  directionOf: (repo: string, indicator: string) => Direction,
): IndicatorSeries {
  const { repo, indicator } = group[0] as SourcedPoint;
  const points = distinctCommits(group).toSorted((a, b) => a.at.localeCompare(b.at));
  const values = points.map((point) => point.value);
  const latest = values.at(-1) ?? 0;
  const direction = directionOf(repo, indicator);
  const history = values.slice(0, -1);
  const evaluation = evaluateIndicator({ value: latest, direction, history, tolerance: null });
  const { best, drawdown, trend } = evaluation;
  return { repo, indicator, direction, points, latest, best, drawdown, trend };
}

/** One point per commit: the `tolva/history` value when there is one, the newest recorded status. */
function distinctCommits(group: SourcedPoint[]): IndicatorPoint[] {
  const newestFirst = group.toSorted((a, b) => b.at.localeCompare(a.at));
  const byCommit = Object.groupBy(newestFirst, (point, index) => point.commit ?? `\0${index}`);
  return Object.values(byCommit).map((same = []) => {
    const kept = same.find((point) => point.source === 'history') ?? (same[0] as SourcedPoint);
    const status = same.find((point) => point.status !== null)?.status ?? null;
    return { at: kept.at, commit: kept.commit, value: kept.value, status };
  });
}
