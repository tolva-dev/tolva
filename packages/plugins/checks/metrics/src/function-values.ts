import type { Rule, RuleInput } from '@tolva/core';
import { codeMetrics, measuredProductFiles, type MeasuredFunction } from '@tolva/plugin';

export const functionLengthP90 = valueRule({
  id: 'metrics/function-length-p90',
  summary:
    'The 90th percentile of the lines of code of functions in non-test, non-generated sources (raw value)',
  unit: 'lines',
  direction: 'down',
  of: (functions) =>
    percentile(
      functions.map((fn) => fn.nloc),
      0.9,
    ),
});

export const halsteadVolumeTotal = valueRule({
  id: 'metrics/halstead-volume-total',
  summary:
    'Halstead volume summed over the functions of non-test, non-generated sources (raw value)',
  unit: 'bits',
  direction: 'down',
  of: (functions) => round(sum(functions.map((fn) => fn.halstead.volume))),
});

export const maintainabilityAvg = valueRule({
  id: 'metrics/maintainability-avg',
  summary:
    'The mean maintainability index (0–100) of the functions of non-test, non-generated sources (raw value)',
  unit: 'index',
  direction: 'up',
  of: (functions) =>
    functions.length === 0
      ? undefined
      : round(sum(functions.map((fn) => fn.maintainability)) / functions.length),
});

interface ValueSpec {
  id: string;
  summary: string;
  unit: string;
  direction: 'up' | 'down';
  of(functions: MeasuredFunction[]): number | undefined;
}

/** An informational value metric over the engine's functions; it has no signals. */
function valueRule({ id, summary, unit, direction, of }: ValueSpec): Rule {
  const value = (input: RuleInput) => {
    const functions = measuredProductFiles(input)?.flatMap((file) => file.functions);
    return functions && of(functions);
  };
  return {
    id,
    summary,
    aspect: 'maintainability',
    severity: 'low',
    uses: [codeMetrics.id],
    detect: () => [],
    metric: { direction, unit, value, informational: true },
  };
}

/** The nearest-rank percentile `rank` (0 to 1) of `values`; none without values. */
export function percentile(values: number[], rank: number): number | undefined {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(rank * sorted.length) - 1)];
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
