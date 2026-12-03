import {
  outputOf,
  reportArtifacts,
  signalOf,
  type BenchmarkResult,
  type Module,
  type Plugin,
  type Provider,
  type Rule,
} from '@tolva/core';
import { regressions, type Regression } from './compare.ts';
import { defaultOf, optionOf } from './options.ts';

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
    { key: 'threshold', default: defaultOf('threshold') },
    { key: 'noise', default: defaultOf('noise') },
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

function regressionsOf(input: Parameters<Rule['detect']>[0]): Regression[] {
  const limits = {
    threshold: optionOf(input.config, 'threshold'),
    noise: optionOf(input.config, 'noise'),
  };
  return regressions(outputOf(input, benchmarks), limits);
}

function signalFor({ head, base, percent }: Regression): ReturnType<typeof signalOf> {
  const change = `${base.value} → ${head.value} ${head.unit}`;
  return signalOf(regression, 'bench', {
    target: { kind: 'benchmark', id: head.name },
    location: null,
    message: `is ${percent}% worse than the base (${change}, ±${head.stddev})`,
    value: { base: base.value, head: head.value, unit: head.unit, percent },
    key: [head.name],
    fixable: 'none',
  });
}
