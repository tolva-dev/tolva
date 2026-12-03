import type { Direction } from '../model/indicator.ts';
import { defaultScales, scoreCap, type TradeoffPolicy } from './tradeoff-policy.ts';

/** What an indicator's scale depends on. */
export interface ScaleInput {
  id: string;
  unit: string;
  tolerance: number | null;
  base: number | null;
  informational?: true | undefined;
}

/**
 * The policy's scale for the indicator, else the tolerance of a judged indicator (at least 1),
 * else the unit's default for an informational one, else 5% of its base (at least 1).
 */
export function indicatorScale(indicator: ScaleInput, policy: TradeoffPolicy): number {
  const configured = policy.scales?.[indicator.id];
  if (configured !== undefined) return configured;
  if (!indicator.informational) return Math.max(indicator.tolerance ?? 1, 1);
  return defaultScales[indicator.unit] ?? Math.max(Math.abs(indicator.base ?? 0) * 0.05, 1);
}

/** A delta in scales, positive when better, capped at the score cap either way. */
export function normalizedMove(delta: number, direction: Direction, scale: number): number {
  const better = direction === 'down' ? -delta : delta;
  return Math.max(-scoreCap, Math.min(scoreCap, better / scale));
}
