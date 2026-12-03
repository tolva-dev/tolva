import type { Module, Rule } from '../contracts/module.ts';
import type { Aspect } from '../model/aspect.ts';
import type { HistoryEntry } from '../model/history.ts';
import { countTolerance, type Direction, type Weight } from '../model/indicator.ts';
import { weightFactors, type TradeoffPolicy } from './tradeoff-policy.ts';
import { sizeReference } from './tradeoff-normalize-policy.ts';
import { indicatorScale, normalizedMove } from './tradeoff-scales.ts';
import { growthOf, isSizeLike, relativeMove } from './tradeoff-sizing.ts';

/** A recorded indicator a rule describes: what scoring its moves needs. */
export interface ScoredIndicator {
  id: string;
  aspect: Aspect;
  unit: string;
  direction: Direction;
  weight: Weight;
  tolerance: number | null;
  informational?: true;
  kind?: 'size';
}

/** One recorded commit and each indicator's score for its move from the commit before. */
export interface CommitStep {
  commit: string;
  recordedAt: string;
  scores: Record<string, number>;
}

/** The indicators the modules' rules describe, weighted by the purpose; unknown ids are left out. */
export function scoredIndicators(
  modules: readonly Module[],
  weights: Partial<Record<Aspect, Weight>>,
): ScoredIndicator[] {
  return modules.flatMap((module) => module.rules).map((rule) => scoredOf(rule, weights));
}

/**
 * Each entry's indicator scores against the entry before it, as a per-PR trade-off scores base →
 * head; the first entry, and an indicator either side did not record, score nothing. A commit has
 * no work type, so a size-like indicator is always scored by its move beyond the code's growth.
 */
export function commitSteps(
  entries: readonly HistoryEntry[],
  indicators: readonly ScoredIndicator[],
  policy: TradeoffPolicy,
): CommitStep[] {
  return entries.map((entry, index) => ({
    commit: entry.commit,
    recordedAt: entry.recordedAt,
    scores: scoresOf(entries[index - 1], entry, indicators, policy),
  }));
}

function scoredOf(rule: Rule, weights: Partial<Record<Aspect, Weight>>): ScoredIndicator {
  const weight = weights[rule.aspect] ?? 'normal';
  const informational = rule.metric?.informational === true;
  return {
    ...{ id: rule.id, aspect: rule.aspect, unit: rule.metric?.unit ?? 'signals', weight },
    direction: rule.metric?.direction ?? 'down',
    tolerance: informational ? null : countTolerance(weight),
    ...(informational && { informational: true as const }),
    ...(rule.metric?.kind && { kind: rule.metric.kind }),
  };
}

function scoresOf(
  before: HistoryEntry | undefined,
  after: HistoryEntry,
  indicators: readonly ScoredIndicator[],
  policy: TradeoffPolicy,
): Record<string, number> {
  if (!before) return {};
  const growth = growthOf(before.values[sizeReference], after.values[sizeReference]);
  const measured = indicators.filter(
    (indicator) =>
      before.values[indicator.id] !== undefined && after.values[indicator.id] !== undefined,
  );
  return Object.fromEntries(
    measured.map((indicator) => {
      const base = before.values[indicator.id] ?? 0;
      const head = after.values[indicator.id] ?? 0;
      const sized = growth !== undefined && isSizeLike(indicator, policy);
      const move = sized ? relativeMove(base, head, growth).excess : head - base;
      return [indicator.id, scoreOf(indicator, base, move, policy)];
    }),
  );
}

function scoreOf(indicator: ScoredIndicator, base: number, move: number, policy: TradeoffPolicy) {
  const scale = indicatorScale({ ...indicator, base }, policy);
  return normalizedMove(move, indicator.direction, scale) * weightFactors[indicator.weight];
}
