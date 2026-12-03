import type { Aspect } from '../model/aspect.ts';
import type { Direction, Weight } from '../model/indicator.ts';
import type { DiffIndicatorReport, DiffReport } from '../signals/diff.ts';
import type { PartDelta } from '../signals/parts.ts';
import { defaultScales, scoreCap, weightFactors, type TradeoffPolicy } from './tradeoff-policy.ts';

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
  const scale = scaleOf(indicator, policy);
  const delta = base === null ? null : value - base;
  const normalized = delta === null ? null : clamp((direction === 'down' ? -delta : delta) / scale);
  return {
    ...{ id, aspect, unit, direction, base, head: value, delta, scale, weight, normalized },
    score: normalized === null ? null : normalized * weightFactors[weight],
    ...(indicator.informational && { informational: true as const }),
    ...(indicator.partDeltas?.length && { parts: indicator.partDeltas.slice(0, shownParts) }),
  };
}

/**
 * The policy's scale for the indicator, else the tolerance of a judged indicator (at least 1),
 * else the unit's default for an informational one, else 5% of its base (at least 1).
 */
function scaleOf(indicator: DiffIndicatorReport, policy: TradeoffPolicy): number {
  const configured = policy.scales?.[indicator.id];
  if (configured !== undefined) return configured;
  if (!indicator.informational) return Math.max(indicator.tolerance ?? 1, 1);
  return defaultScales[indicator.unit] ?? Math.max(Math.abs(indicator.base ?? 0) * 0.05, 1);
}

function clamp(value: number): number {
  return Math.max(-scoreCap, Math.min(scoreCap, value));
}
