import type { Aspect } from '../model/aspect.ts';
import type { HistoryEntry } from '../model/history.ts';
import type { AspectPoint, AspectScore } from './aspect-points.ts';
import type { CommitStep, ScoredIndicator } from './aspect-steps.ts';
import { round } from './tradeoff-offsets.ts';

/** One indicator over the window: its first and last value and the sum of its weighted moves. */
export interface IndicatorMove {
  id: string;
  aspect: Aspect;
  unit: string;
  from: number | null;
  to: number | null;
  score: number;
}

/** An aspect that gained over the window while another paid for it, and how often they diverged. */
export interface AspectPayment {
  gainer: Aspect;
  payer: Aspect;
  gain: number;
  cost: number;
  /** Commits where the gainer moved up while the payer moved down. */
  opposite: number;
}

/** The most indicator moves shown. */
export const shownMovers = 5;

/** The indicators that moved the score most over the window, largest first. */
export function indicatorMoves(
  entries: readonly HistoryEntry[],
  steps: readonly CommitStep[],
  indicators: readonly ScoredIndicator[],
): IndicatorMove[] {
  return indicators
    .map(({ id, aspect, unit }) => ({
      ...{ id, aspect, unit },
      from: entries.find((entry) => entry.values[id] !== undefined)?.values[id] ?? null,
      to: entries.findLast((entry) => entry.values[id] !== undefined)?.values[id] ?? null,
      score: round(steps.reduce((sum, step) => sum + (step.scores[id] ?? 0), 0)),
    }))
    .filter((move) => move.score !== 0)
    .sort((a, b) => Math.abs(b.score) - Math.abs(a.score) || a.id.localeCompare(b.id))
    .slice(0, shownMovers);
}

/** Every pair of an aspect that gained and one that lost over the window, the closest trade first. */
export function aspectPayments(
  scores: readonly AspectScore[],
  points: readonly AspectPoint[],
): AspectPayment[] {
  const gainers = scores.filter((score) => score.score > 0);
  const payers = scores.filter((score) => score.score < 0);
  return gainers
    .flatMap((gainer) =>
      payers.map((payer) => ({
        ...{ gainer: gainer.aspect, payer: payer.aspect, gain: gainer.score, cost: payer.score },
        opposite: oppositeMoves(points, gainer.aspect, payer.aspect),
      })),
    )
    .sort(
      (a, b) => Math.min(b.gain, -b.cost) - Math.min(a.gain, -a.cost) || b.opposite - a.opposite,
    );
}

function oppositeMoves(points: readonly AspectPoint[], up: Aspect, down: Aspect): number {
  const moveOf = (index: number, aspect: Aspect) =>
    (points[index]?.aspects[aspect] ?? 0) - (points[index - 1]?.aspects[aspect] ?? 0);
  return points.filter((_, index) => index > 0 && moveOf(index, up) > 0 && moveOf(index, down) < 0)
    .length;
}
