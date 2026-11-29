import { aspects, type Aspect } from './aspect.ts';
import type { HistoryEntry } from './history.ts';
import { seriesOf } from './history.ts';
import {
  countTolerance,
  evaluateIndicator,
  type IndicatorEvaluation,
  type Weight,
} from './indicator.ts';
import type { Module } from '../contracts/module.ts';

export interface QualityStatus {
  commit: string | undefined;
  recordedAt: string | undefined;
  aspects: { id: Aspect; weight: Weight; indicators: IndicatorStatusReport[] }[];
}

export interface IndicatorStatusReport extends IndicatorEvaluation {
  id: string;
  summary: string;
  value: number;
  tolerance: number | null;
}

export function qualityStatus(
  entries: HistoryEntry[],
  modules: Module[],
  weights: Partial<Record<Aspect, Weight>>,
): QualityStatus {
  const latest = entries.at(-1);
  const series = seriesOf(entries);
  const rules = modules.flatMap((module) => module.rules).filter((rule) => series.has(rule.id));
  const report = aspects
    .map((aspect) => {
      const weight = weights[aspect] ?? 'normal';
      const inAspect = rules.filter((rule) => rule.aspect === aspect);
      const indicators = inAspect.map((rule) => {
        const values = series.get(rule.id) ?? [];
        const value = values.at(-1) ?? 0;
        const tolerance = countTolerance(weight);
        const evaluation = evaluateIndicator({
          value,
          direction: 'down',
          history: values.slice(0, -1),
          tolerance,
        });
        return { id: rule.id, summary: rule.summary, value, tolerance, ...evaluation };
      });
      return { id: aspect, weight, indicators };
    })
    .filter((aspect) => aspect.indicators.length > 0);
  return { commit: latest?.commit, recordedAt: latest?.recordedAt, aspects: report };
}
