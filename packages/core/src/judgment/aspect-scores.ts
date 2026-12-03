import type { Module } from '../contracts/module.ts';
import type { Aspect } from '../model/aspect.ts';
import type { HistoryEntry } from '../model/history.ts';
import type { Weight } from '../model/indicator.ts';
import {
  aspectPayments,
  indicatorMoves,
  type AspectPayment,
  type IndicatorMove,
} from './aspect-moves.ts';
import {
  aspectPoints,
  aspectScores,
  scoreTrend,
  type AspectPoint,
  type AspectScore,
  type ScoreTrend,
} from './aspect-points.ts';
import { commitSteps, scoredIndicators } from './aspect-steps.ts';
import type { NetClass } from './tradeoff-offsets.ts';
import { defaultNeutralBand, type TradeoffPolicy } from './tradeoff-policy.ts';

export type { AspectPayment, IndicatorMove } from './aspect-moves.ts';
export type { AspectPoint, AspectScore, ScoreTrend } from './aspect-points.ts';

export interface RepositoryTradeoffInput {
  entries: readonly HistoryEntry[];
  modules: readonly Module[];
  weights: Partial<Record<Aspect, Weight>>;
  /** `verify.tradeoff` of the repository config: its scales and neutral band. */
  policy: TradeoffPolicy;
  /** How many recorded commits, the latest last, to score; 30 by default. */
  window?: number | undefined;
}

/** The repository's trade-off over a window of recorded commits. */
export interface RepositoryTradeoff {
  window: number;
  commits: number;
  net: number;
  class: NetClass;
  band: number;
  trend: ScoreTrend | null;
  aspects: AspectScore[];
  points: AspectPoint[];
  movers: IndicatorMove[];
  payers: AspectPayment[];
}

export const defaultTradeoffWindow = 30;

/** Per-aspect scores per recorded commit, the net and its trend, the movers, and who pays. */
export function repositoryTradeoff(input: RepositoryTradeoffInput): RepositoryTradeoff {
  const window = input.window ?? defaultTradeoffWindow;
  const entries = input.entries.slice(-window);
  const recorded = new Set(entries.flatMap((entry) => Object.keys(entry.values)));
  const indicators = scoredIndicators(input.modules, input.weights).filter((i) =>
    recorded.has(i.id),
  );
  const steps = commitSteps(entries, indicators, input.policy);
  const points = aspectPoints(steps, indicators);
  const scores = aspectScores(points, indicators, input.weights);
  const net = points.at(-1)?.net ?? 0;
  const band = input.policy.neutral ?? defaultNeutralBand;
  return {
    ...{ window, commits: entries.length, net, class: classOf(net, band), band },
    trend: scoreTrend(points.map((point) => point.net)),
    ...{ aspects: scores, points, movers: indicatorMoves(entries, steps, indicators) },
    payers: aspectPayments(scores, points),
  };
}

function classOf(net: number, band: number): NetClass {
  return net >= band ? 'improved' : net <= -band ? 'worse' : 'neutral';
}
