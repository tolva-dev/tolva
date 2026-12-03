import { aspects, type Aspect } from '../model/aspect.ts';
import type { CheckOptions, RuleFinding } from './check.ts';
import type { Direction, IndicatorEvaluation, Weight } from '../model/indicator.ts';
import { ruleIndicator } from '../model/rule-indicator.ts';
import type { MetricPoint, Rule } from '../contracts/module.ts';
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
  const { rule, signals, metric, parts, series } = finding;
  if (series) return series.map((point) => pointIndicator(rule, point, weight, options));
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

/** One indicator of a rule's series, judged as the rule's own would be with the point's unit and direction. */
function pointIndicator(
  rule: Rule,
  point: MetricPoint,
  weight: Weight,
  options: CheckOptions,
): IndicatorReport {
  const id = `${rule.id}:${point.key}`;
  const metric = rule.metric && {
    ...rule.metric,
    ...(point.unit !== undefined && { unit: point.unit }),
    ...(point.direction !== undefined && { direction: point.direction }),
  };
  const history = options.history?.get(id) ?? [];
  const evaluated = ruleIndicator(
    { ...rule, ...(metric && { metric }) },
    {
      value: point.value,
      history,
      weight,
    },
  );
  const { direction, unit, ...indicator } = evaluated;
  const summary = point.summary ?? rule.summary;
  return {
    ...{ id, summary, direction, unit, value: point.value, ...indicator, signals: [] },
    ...(rule.metric?.informational === true && { informational: true as const }),
  };
}
