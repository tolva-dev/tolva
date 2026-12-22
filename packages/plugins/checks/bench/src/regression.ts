import {
  benchLimitsOf,
  compareBenchmarks,
  defaultBenchLimits,
  outputOf,
  signalOf,
  type BenchComparison,
  type BenchmarkResult,
  type Rule,
} from '@tolva/core';
import { benchmarks } from './provider.ts';
import { perfBrief, perfPolicy } from './perf.ts';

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
  brief: perfBrief,
  agentFix: perfPolicy,
};

function regressionsOf(input: Parameters<Rule['detect']>[0]): BenchComparison[] {
  const results = outputOf(input, benchmarks);
  const of = (run: BenchmarkResult['run']) => results.filter((result) => result.run === run);
  return compareBenchmarks(of('head'), of('base'), benchLimitsOf(input.config)).filter(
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
    fixable: 'agent',
  });
}
