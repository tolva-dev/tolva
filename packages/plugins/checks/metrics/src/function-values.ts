import { rawValueRule, type MeasuredFunction, type MetricKind } from '@tolva/plugin';

export const functionLengthP90 = functionValue({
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

export const halsteadVolumeTotal = functionValue({
  id: 'metrics/halstead-volume-total',
  summary:
    'Halstead volume summed over the functions of non-test, non-generated sources (raw value)',
  unit: 'bits',
  direction: 'down',
  kind: 'size',
  of: (functions) => round(sum(functions.map((fn) => fn.halstead.volume))),
});

export const maintainabilityAvg = functionValue({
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

interface FunctionValueSpec {
  id: string;
  summary: string;
  unit: string;
  direction: 'up' | 'down';
  kind?: MetricKind;
  of(functions: MeasuredFunction[]): number | undefined;
}

/** A raw value over every function the engine measured outside tests and generated files. */
function functionValue({ of, ...spec }: FunctionValueSpec) {
  return rawValueRule({ ...spec, of: (files) => of(files.flatMap((file) => file.functions)) });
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
