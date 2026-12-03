import {
  compareBenchmarks,
  defaultBenchLimits,
  outputOf,
  reportArtifacts,
  signalOf,
  type BenchComparison,
  type BenchmarkResult,
  type Module,
  type Plugin,
  type Provider,
  type Rule,
} from '@tolva/core';
import { limitsOf } from './options.ts';

export const benchmarks: Provider<BenchmarkResult[]> = {
  id: 'tolva-bench',
  run: ({ reports }) => reports.read(reportArtifacts.bench),
};

export const results: Rule = {
  id: 'bench/result',
  summary: 'Each benchmark of the tolva-bench CI artifact, one indicator per benchmark',
  aspect: 'performance-efficiency',
  severity: 'low',
  uses: [benchmarks.id],
  metric: {
    direction: 'down',
    unit: 'ms',
    informational: true,
    value: () => undefined,
    series: (input) =>
      outputOf(input, benchmarks)
        .filter((result) => result.run === 'head')
        .map(({ name, value, unit, better }) => ({
          key: name,
          value,
          unit,
          direction: better === 'lower' ? 'down' : 'up',
          summary: `Benchmark ${name}`,
        })),
  },
  detect: () => [],
};

export const regression: Rule = {
  id: 'bench/regression',
  summary:
    'Benchmarks worse than the base measured on the same runner, beyond the threshold and the noise',
  aspect: 'performance-efficiency',
  severity: 'medium',
  uses: [benchmarks.id],
  thresholds: [
    { key: 'threshold', default: defaultBenchLimits.threshold },
    { key: 'noise', default: defaultBenchLimits.noise },
  ],
  metric: {
    direction: 'down',
    unit: 'benchmarks',
    informational: true,
    value: (input) => regressionsOf(input).length,
  },
  detect: (input) => regressionsOf(input).map(signalFor),
};

export const bench: Module = {
  id: 'bench',
  summary: 'Benchmarks from the tolva-bench CI artifact, head against base on the same runner',
  appliesTo: () => true,
  requires: { artifacts: [reportArtifacts.bench] },
  providers: [benchmarks],
  rules: [results, regression],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-bench', modules: [bench] };

export default plugin;

function regressionsOf(input: Parameters<Rule['detect']>[0]): BenchComparison[] {
  const results = outputOf(input, benchmarks);
  const of = (run: BenchmarkResult['run']) => results.filter((result) => result.run === run);
  return compareBenchmarks(of('head'), of('base'), limitsOf(input.config)).filter(
    (comparison) => comparison.outcome === 'regressed',
  );
}

function signalFor({ head, base, worse }: BenchComparison): ReturnType<typeof signalOf> {
  const change = `${base.value} → ${head.value} ${head.unit}`;
  return signalOf(regression, 'bench', {
    target: { kind: 'benchmark', id: head.name },
    location: null,
    message: `is ${worse}% worse than the base (${change}, ±${head.stddev})`,
    value: { base: base.value, head: head.value, unit: head.unit, percent: worse },
    key: [head.name],
    fixable: 'none',
  });
}
