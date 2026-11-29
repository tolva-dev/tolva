import { aspects, type Aspect } from '../model/aspect.ts';
import type { CheckOptions, RuleFinding } from './check.ts';
import {
  countTolerance,
  evaluateIndicator,
  type Direction,
  type IndicatorEvaluation,
  type Weight,
} from '../model/indicator.ts';
import type { Signal } from './signal.ts';

export interface AspectReport {
  id: Aspect;
  weight: Weight;
  indicators: IndicatorReport[];
}

export interface IndicatorReport extends IndicatorEvaluation {
  id: string;
  summary: string;
  direction: Direction;
  unit: string;
  value: number;
  tolerance: number | null;
  target: number;
  signals: Signal[];
}

export function buildAspects(findings: RuleFinding[], options: CheckOptions): AspectReport[] {
  return aspects
    .map((aspect) => {
      const weight = options.weights?.[aspect] ?? 'normal';
      const inAspect = findings.filter((finding) => finding.rule.aspect === aspect);
      return {
        id: aspect,
        weight,
        indicators: inAspect.flatMap((f) => indicatorOf(f, weight, options)),
      };
    })
    .filter((aspect) => aspect.indicators.length > 0);
}

function indicatorOf(
  finding: RuleFinding,
  weight: Weight,
  options: CheckOptions,
): IndicatorReport[] {
  const { rule, signals, metric } = finding;
  if (rule.metric && metric === undefined) return [];
  const direction = rule.metric?.direction ?? 'down';
  const value = rule.metric ? (metric ?? 0) : signals.length;
  const target = rule.metric?.target ?? (direction === 'up' ? 100 : 0);
  const tolerance = countTolerance(weight);
  const history = options.history?.get(rule.id) ?? [];
  const evaluation = evaluateIndicator({ value, direction, history, tolerance });
  const unit = rule.metric?.unit ?? 'signals';
  return [
    {
      id: rule.id,
      summary: rule.summary,
      direction,
      unit,
      value,
      tolerance,
      target,
      ...evaluation,
      signals,
    },
  ];
}
