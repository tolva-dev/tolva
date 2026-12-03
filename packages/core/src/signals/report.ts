import { aspects, type Aspect } from '../model/aspect.ts';
import type { CheckOptions, RuleFinding } from './check.ts';
import type { Direction, IndicatorEvaluation, Weight } from '../model/indicator.ts';
import { ruleIndicator } from '../model/rule-indicator.ts';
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
  /** A raw value that is charted but never judged, such as lines of code. */
  informational?: true;
  /** `size` for a value that grows with the code base, scored per line of feature work. */
  kind?: 'size';
  /** The value's breakdown by part, such as per function, when its rule gives one. */
  parts?: Record<string, number>;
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
  const { rule, signals, metric, parts } = finding;
  if (rule.metric && metric === undefined) return [];
  const value = rule.metric ? (metric ?? 0) : signals.length;
  const history = options.history?.get(rule.id) ?? [];
  const { direction, unit, ...indicator } = ruleIndicator(rule, { value, history, weight });
  const informational = rule.metric?.informational === true && { informational: true as const };
  const kind = rule.metric?.kind && { kind: rule.metric.kind };
  return [
    {
      ...{ id: rule.id, summary: rule.summary, direction, unit, value, ...indicator, signals },
      ...informational,
      ...kind,
      ...(parts && { parts }),
    },
  ];
}
