import type { Aspect } from '../model/aspect.ts';
import type { Direction, Weight } from '../model/indicator.ts';
import type { DiffIndicatorReport, DiffReport } from '../signals/diff.ts';
import type { PartDelta } from '../signals/parts.ts';
import { weightFactors, type TradeoffPolicy } from './tradeoff-policy.ts';
import { indicatorScale, normalizedMove } from './tradeoff-scales.ts';

/** One indicator base → head; `score` is its share of the net score, positive when it improved. */
export interface TradeoffDelta {
  id: string;
  aspect: Aspect;
  unit: string;
  direction: Direction;
  base: number | null;
  head: number;
  delta: number | null;
  scale: number;
  weight: Weight;
  /** The delta in scales, positive when better; `null` when the base did not measure it. */
  normalized: number | null;
  score: number | null;
  informational?: true;
  /** The parts that changed most, such as functions, when the engine broke the value down. */
  parts?: PartDelta[];
}

/** The most changed parts a delta shows. */
export const shownParts = 5;

/** A value of the change itself, shown beside the deltas but not scored: its finding is weighed. */
export interface ChangeValue {
  id: string;
  unit: string;
  value: number | null;
  limit: number | null;
}

/** Every measured indicator's delta, weighted by the base branch's purpose. */
export function tradeoffDeltas(
  quality: DiffReport,
  weights: Partial<Record<Aspect, Weight>>,
  policy: TradeoffPolicy,
): TradeoffDelta[] {
  return quality.aspects.flatMap((aspect) =>
    aspect.indicators.map((indicator) =>
      deltaOf(indicator, aspect.id, weights[aspect.id] ?? aspect.weight, policy),
    ),
  );
}

function deltaOf(
  indicator: DiffIndicatorReport,
  aspect: Aspect,
  weight: Weight,
  policy: TradeoffPolicy,
): TradeoffDelta {
  const { id, unit, direction, base, value } = indicator;
  const scale = indicatorScale(indicator, policy);
  const delta = base === null ? null : value - base;
  const normalized = delta === null ? null : normalizedMove(delta, direction, scale);
  return {
    ...{ id, aspect, unit, direction, base, head: value, delta, scale, weight, normalized },
    score: normalized === null ? null : normalized * weightFactors[weight],
    ...(indicator.informational && { informational: true as const }),
    ...(indicator.partDeltas?.length && { parts: indicator.partDeltas.slice(0, shownParts) }),
  };
}
