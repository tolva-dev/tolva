import { aspects, type Aspect } from '../model/aspect.ts';
import { slopeOf, type Weight } from '../model/indicator.ts';
import type { CommitStep, ScoredIndicator } from './aspect-steps.ts';
import { round } from './tradeoff-offsets.ts';

export interface ScoreTrend {
  slope: number;
  heading: 'better' | 'worse' | 'flat';
}

/** One aspect's score over the window: the sum of its indicators' weighted moves. */
export interface AspectScore {
  aspect: Aspect;
  weight: Weight;
  score: number;
  trend: ScoreTrend | null;
  indicators: number;
}

/** Each aspect's score and the net at one commit, counted from the window's first commit. */
export interface AspectPoint {
  commit: string;
  recordedAt: string;
  net: number;
  aspects: Partial<Record<Aspect, number>>;
}

/** The running per-aspect totals of the steps' scores, one point per commit. */
export function aspectPoints(
  steps: readonly CommitStep[],
  indicators: readonly ScoredIndicator[],
): AspectPoint[] {
  const aspectOf = new Map(indicators.map((indicator) => [indicator.id, indicator.aspect]));
  const moves = steps.map((step) => movesOf(step, aspectOf));
  return steps.map(({ commit, recordedAt }, index) => {
    const totals = sumOf(moves.slice(0, index + 1));
    const net = round(Object.values(totals).reduce((sum, score) => sum + score, 0));
    const rounded = Object.fromEntries(Object.entries(totals).map(([a, s]) => [a, round(s)]));
    return { commit, recordedAt, net, aspects: rounded };
  });
}

/** Each aspect with a recorded indicator: its score at the last point and its trend. */
export function aspectScores(
  points: readonly AspectPoint[],
  indicators: readonly ScoredIndicator[],
  weights: Partial<Record<Aspect, Weight>>,
): AspectScore[] {
  const counts = Object.groupBy(indicators, (indicator) => indicator.aspect);
  return aspects
    .filter((aspect) => (counts[aspect]?.length ?? 0) > 0)
    .map((aspect) => ({
      ...{ aspect, weight: weights[aspect] ?? 'normal' },
      score: points.at(-1)?.aspects[aspect] ?? 0,
      trend: scoreTrend(points.map((point) => point.aspects[aspect] ?? 0)),
      indicators: counts[aspect]?.length ?? 0,
    }));
}

/** The slope of a score series per commit, when it has three points or more. */
export function scoreTrend(values: readonly number[]): ScoreTrend | null {
  if (values.length < 3) return null;
  const slope = round(slopeOf(values));
  return { slope, heading: slope > 0 ? 'better' : slope < 0 ? 'worse' : 'flat' };
}

type Totals = Partial<Record<Aspect, number>>;

function movesOf(step: CommitStep, aspectOf: ReadonlyMap<string, Aspect>): Totals {
  return Object.entries(step.scores).reduce<Totals>((totals, [id, score]) => {
    const aspect = aspectOf.get(id);
    return aspect ? { ...totals, [aspect]: (totals[aspect] ?? 0) + score } : totals;
  }, {});
}

function sumOf(moves: readonly Totals[]): Totals {
  return moves.reduce<Totals>(
    (totals, move) =>
      Object.entries(move).reduce<Totals>(
        (sum, [aspect, score]) => ({ ...sum, [aspect]: (sum[aspect as Aspect] ?? 0) + score }),
        totals,
      ),
    {},
  );
}
