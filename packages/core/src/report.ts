import { aspects, type Aspect } from './aspect.ts';
import type { CheckOptions, Finding } from './check.ts';
import {
  countTolerance,
  evaluateIndicator,
  type Direction,
  type IndicatorEvaluation,
  type Weight,
} from './indicator.ts';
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
  value: number;
  tolerance: number | null;
  target: number;
  signals: Signal[];
}

export function buildAspects(findings: Finding[], options: CheckOptions): AspectReport[] {
  return aspects
    .map((aspect) => {
      const weight = options.weights?.[aspect] ?? 'normal';
      const inAspect = findings.filter((finding) => finding.rule.aspect === aspect);
      return {
        id: aspect,
        weight,
        indicators: inAspect.map((f) => countIndicator(f, weight, options)),
      };
    })
    .filter((aspect) => aspect.indicators.length > 0);
}

function countIndicator({ rule, signals }: Finding, weight: Weight, options: CheckOptions) {
  const tolerance = countTolerance(weight);
  const history = options.history?.get(rule.id) ?? [];
  const value = signals.length;
  const evaluation = evaluateIndicator({ value, direction: 'down', history, tolerance });
  return {
    id: rule.id,
    summary: rule.summary,
    direction: 'down',
    value,
    tolerance,
    target: 0,
    ...evaluation,
    signals,
  } satisfies IndicatorReport;
}
