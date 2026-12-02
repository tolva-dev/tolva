import type { Rule } from '../contracts/module.ts';
import {
  countTolerance,
  evaluateIndicator,
  type Direction,
  type IndicatorEvaluation,
  type Weight,
} from './indicator.ts';

export interface RuleIndicator extends IndicatorEvaluation {
  direction: Direction;
  unit: string;
  target: number;
  tolerance: number | null;
}

/**
 * A rule's indicator at `value`: a value metric in its own direction and unit, a signal count
 * lower-is-better. An informational metric has no tolerance and is never judged, so it stays ok.
 */
export function ruleIndicator(
  rule: Rule,
  { value, history, weight }: { value: number; history: readonly number[]; weight: Weight },
): RuleIndicator {
  const direction = rule.metric?.direction ?? 'down';
  const informational = rule.metric?.informational === true;
  const tolerance = informational ? null : countTolerance(weight);
  const evaluation = evaluateIndicator({ value, direction, history, tolerance });
  return {
    direction,
    unit: rule.metric?.unit ?? 'signals',
    tolerance,
    target: rule.metric?.target ?? (direction === 'up' ? 100 : 0),
    ...evaluation,
    ...(informational && { status: 'ok' as const }),
  };
}
